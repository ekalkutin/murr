import { once } from 'node:events';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { MachinesErrorCode } from '@murr/contracts/server/machines';

import {
  PairingCodeInvalid,
  PairingUnconfirmed,
  RestorationRefused,
} from '../../application/exceptions/index.js';

import { PairingApiImpl } from './pairing-api.impl.js';

const machineId = crypto.randomUUID();
const answer = vi.fn<RequestListener>();
let server: Server;

const pair = () => {
  const { port } = server.address() as AddressInfo;

  return new PairingApiImpl().pair(`http://127.0.0.1:${port}`, {
    code: 'ABCD-2345',
    name: 'home-pc',
    publicKey: 'a2V5',
  });
};

beforeEach(async () => {
  answer.mockReset();
  server = createServer(answer).listen(0, '127.0.0.1');
  await once(server, 'listening');
});

afterEach(() => server.close());

it('asks again when the answer is lost', async () => {
  answer
    .mockImplementationOnce((request) => void request.socket.destroy())
    .mockImplementationOnce((_, response) => void response.writeHead(504).end())
    .mockImplementationOnce(
      (_, response) => void response.end(JSON.stringify({ machineId })),
    );

  expect(await pair()).toEqual({ machineId });
});

it('tells that the pairing is unconfirmed when no answer comes', async () => {
  answer.mockImplementation((request) => void request.socket.destroy());

  await expect(pair()).rejects.toThrow(PairingUnconfirmed);
  expect(answer).toHaveBeenCalledTimes(3);
});

it('does not ask again about a wrong code', async () => {
  answer.mockImplementation((_, response) => {
    const body = { code: MachinesErrorCode.PairingCodeInvalid };
    response.writeHead(404).end(JSON.stringify(body));
  });

  await expect(pair()).rejects.toThrow(PairingCodeInvalid);
  expect(answer).toHaveBeenCalledOnce();
});

it.each([
  [404, 'NOT_FOUND', new RestorationRefused('unsupported')],
  [
    409,
    MachinesErrorCode.MachineOfAnotherAccount,
    new RestorationRefused('another-account'),
  ],
  [
    409,
    MachinesErrorCode.MachineNotRestorable,
    new RestorationRefused('not-restorable'),
  ],
  [404, MachinesErrorCode.PairingCodeInvalid, new PairingCodeInvalid()],
])(
  'explains the answer %i %s to a restoration',
  async (status, code, error) => {
    answer.mockImplementation((_, response) => {
      response.writeHead(status).end(JSON.stringify({ code }));
    });
    const { port } = server.address() as AddressInfo;

    await expect(
      new PairingApiImpl().restore(`http://127.0.0.1:${port}`, {
        code: 'ABCD-2345',
        name: 'home-pc',
        publicKey: 'a2V5',
        machineId,
        accountId: null,
        signature: 'a2V5',
      }),
    ).rejects.toThrow(error);
  },
);
