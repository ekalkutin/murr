import { HttpStatus, Injectable } from '@nestjs/common';
import { defer, lastValueFrom, retry, throwError, timer } from 'rxjs';

import { apiErrorSchema } from '@murr/contracts/server/errors';
import {
  MachinesApi,
  MachinesErrorCode,
  pairedMachineSchema,
  type PairedMachineDto,
  type PairMachineDto,
} from '@murr/contracts/server/machines';

import {
  PairingCodeInvalid,
  PairingFailed,
  PairingUnconfirmed,
} from '../../application/exceptions/index.js';
import { PairingApi } from '../../application/ports/index.js';
import { apiUrl } from '../connection/server-url.js';

const REQUEST_TIMEOUT_MS = 15_000;
const RETRY_COUNT = 2;
const RETRY_DELAY_MS = 500;

type Answer = Readonly<{ status: number; body: unknown }>;

@Injectable()
export class PairingApiImpl extends PairingApi {
  /** Повтор безопасен: на тот же ключ сервер вернёт ту же машину. */
  public override async pair(
    serverUrl: string,
    dto: PairMachineDto,
  ): Promise<PairedMachineDto> {
    const pairing = defer(() => this.pairOnce(serverUrl, dto)).pipe(
      retry({
        count: RETRY_COUNT,
        delay: (error) =>
          error instanceof PairingUnconfirmed
            ? timer(RETRY_DELAY_MS)
            : throwError(() => error),
      }),
    );

    return lastValueFrom(pairing);
  }

  private async pairOnce(
    serverUrl: string,
    dto: PairMachineDto,
  ): Promise<PairedMachineDto> {
    const { status, body } = await this.post(serverUrl, dto);
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR)
      throw new PairingUnconfirmed(serverUrl);

    const paired = pairedMachineSchema.safeParse(body);
    if (paired.success) return paired.data;

    const error = apiErrorSchema.safeParse(body);
    if (error.data?.code === MachinesErrorCode.PairingCodeInvalid)
      throw new PairingCodeInvalid();
    throw new PairingFailed(
      `${serverUrl} sent an unexpected answer, ${status}`,
    );
  }

  private async post(serverUrl: string, dto: PairMachineDto): Promise<Answer> {
    try {
      const response = await fetch(apiUrl(serverUrl, MachinesApi.Pair), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dto),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      return {
        status: response.status,
        body: parseJson(await response.text()),
      };
    } catch (error) {
      throw new PairingUnconfirmed(serverUrl, { cause: error });
    }
  }
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
