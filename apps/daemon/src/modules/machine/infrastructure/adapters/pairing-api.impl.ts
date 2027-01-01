import { Injectable } from '@nestjs/common';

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
} from '../../application/exceptions/index.js';
import { PairingApi } from '../../application/ports/index.js';
import { apiUrl } from '../server-url.js';

const REQUEST_TIMEOUT_MS = 15_000;

@Injectable()
export class PairingApiImpl extends PairingApi {
  public override async pair(
    serverUrl: string,
    dto: PairMachineDto,
  ): Promise<PairedMachineDto> {
    const response = await this.post(apiUrl(serverUrl, MachinesApi.Pair), dto);
    const body: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const error = apiErrorSchema.safeParse(body);
      if (error.data?.code === MachinesErrorCode.PairingCodeInvalid)
        throw new PairingCodeInvalid();
      throw new PairingFailed(`${serverUrl} answered ${response.status}`);
    }

    const paired = pairedMachineSchema.safeParse(body);
    if (!paired.success)
      throw new PairingFailed(`${serverUrl} sent an unexpected answer`);

    return paired.data;
  }

  private async post(url: URL, dto: PairMachineDto): Promise<Response> {
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dto),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new PairingFailed(`${url.origin} is unreachable`, { cause: error });
    }
  }
}
