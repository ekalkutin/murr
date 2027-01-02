import { HttpStatus, Injectable } from '@nestjs/common';
import { defer, lastValueFrom, retry, throwError, timer } from 'rxjs';

import { apiErrorSchema } from '@murr/contracts/server/errors';
import {
  MachinesApi,
  MachinesErrorCode,
  pairedMachineSchema,
  type PairedMachineDto,
  type PairMachineDto,
  type RestoreMachineDto,
} from '@murr/contracts/server/machines';

import {
  PairingCodeInvalid,
  PairingFailed,
  PairingUnconfirmed,
  RestorationRefusal,
  RestorationRefused,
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
  public override pair(
    serverUrl: string,
    dto: PairMachineDto,
  ): Promise<PairedMachineDto> {
    return repeat(() => this.request(serverUrl, MachinesApi.Pair, dto));
  }

  /** И здесь повтор безопасен: на тот же запрос сервер ответит так же. */
  public override restore(
    serverUrl: string,
    dto: RestoreMachineDto,
  ): Promise<PairedMachineDto> {
    return repeat(() => this.request(serverUrl, MachinesApi.Restore, dto));
  }

  private async request(
    serverUrl: string,
    path: string,
    dto: PairMachineDto,
  ): Promise<PairedMachineDto> {
    const { status, body } = await this.post(
      apiUrl(serverUrl, path),
      dto,
    ).catch((error: unknown) => {
      throw new PairingUnconfirmed(serverUrl, { cause: error });
    });
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR)
      throw new PairingUnconfirmed(serverUrl);

    const paired = pairedMachineSchema.safeParse(body);
    if (paired.success) return paired.data;

    switch (apiErrorSchema.safeParse(body).data?.code) {
      case MachinesErrorCode.PairingCodeInvalid:
        throw new PairingCodeInvalid();
      case MachinesErrorCode.MachineOfAnotherAccount:
        throw new RestorationRefused(RestorationRefusal.AnotherAccount);
      case MachinesErrorCode.MachineNotRestorable:
        throw new RestorationRefused(RestorationRefusal.NotRestorable);
      default:
        if (path === MachinesApi.Restore && status === HttpStatus.NOT_FOUND)
          throw new RestorationRefused(RestorationRefusal.Unsupported);
        throw new PairingFailed(
          `${serverUrl} sent an unexpected answer, ${status}`,
        );
    }
  }

  private async post(url: URL | string, dto: PairMachineDto): Promise<Answer> {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dto),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    return { status: response.status, body: parseJson(await response.text()) };
  }
}

const repeat = <T>(request: () => Promise<T>): Promise<T> =>
  lastValueFrom(
    defer(request).pipe(
      retry({
        count: RETRY_COUNT,
        delay: (error) =>
          error instanceof PairingUnconfirmed
            ? timer(RETRY_DELAY_MS)
            : throwError(() => error),
      }),
    ),
  );

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
