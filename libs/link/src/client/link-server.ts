import {
  linkAnswerSchema,
  type LinkAnswerDto,
  type LinkOfferDto,
} from '@murr/contracts/daemon/links';
import { API_PREFIX } from '@murr/contracts/server/address';
import { apiErrorSchema } from '@murr/contracts/server/errors';
import { LINK_ANSWER_TIMEOUT_MS, LinksApi } from '@murr/contracts/server/links';

/** The answer of the server was an error. `code` is `null` if it gave none. */
export class ServerRefused extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null) {
    super(`The server answered ${status} ${code ?? ''}`);
    this.status = status;
    this.code = code;
  }
}

/**
 * What a link needs from the server. Throws `ServerRefused`, or anything else if
 * there is no answer. Everything after that goes past the server.
 */
export type LinkServer = Readonly<{
  authorizeDevice: (publicKey: string) => Promise<void>;
  revokeDevice: (deviceId: string) => Promise<void>;
  openLink: (machineId: string, offer: LinkOfferDto) => Promise<LinkAnswerDto>;
}>;

const TIMEOUT_MS = LINK_ANSWER_TIMEOUT_MS + 5_000;

export const createLinkServer = (baseUrl: string = API_PREFIX): LinkServer => {
  const request = async (
    method: string,
    path: string,
    body?: object,
  ): Promise<Response> => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return response;

    const error = apiErrorSchema.safeParse(
      await response.json().catch(() => null),
    );
    throw new ServerRefused(response.status, error.data?.code ?? null);
  };

  return {
    authorizeDevice: async (publicKey) => {
      await request('POST', LinksApi.AuthorizeDevice, { publicKey });
    },
    revokeDevice: async (deviceId) => {
      await request(
        'DELETE',
        LinksApi.RevokeDevice.replace(':deviceId', deviceId),
      );
    },
    openLink: async (machineId, offer) => {
      const response = await request(
        'POST',
        LinksApi.Open.replace(':machineId', machineId),
        offer,
      );
      return linkAnswerSchema.parse(await response.json());
    },
  };
};
