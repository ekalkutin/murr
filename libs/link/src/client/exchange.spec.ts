import { expect, it, vi } from 'vitest';

import {
  LINK_PROTOCOL_VERSION,
  LinkRefusal,
  PortMapping,
  type LinkAnswerDto,
} from '@murr/contracts/daemon/links';
import { IdentityErrorCode } from '@murr/contracts/server/identity';
import { LinksErrorCode } from '@murr/contracts/server/links';

import type { DeviceKey, DeviceStore } from './device-store.ts';
import { exchange, toRefusal } from './dial-machine.ts';
import { LinkProblem } from './link-failure.ts';
import { ServerRefused, type LinkServer } from './link-server.ts';

const accepted: LinkAnswerDto = {
  status: 'accepted',
  sdp: 'answer',
  network: {
    hasExternalAddress: true,
    portMapping: PortMapping.Stable,
    isPublic: false,
    udpPort: null,
  },
};
const refused = (
  reason: typeof LinkRefusal.DeviceRevoked | typeof LinkRefusal.DeviceUnknown,
): LinkAnswerDto => ({
  status: 'refused',
  reason,
  protocolVersion: LINK_PROTOCOL_VERSION,
});

/** The server was restored from a copy, the machine remembers more. */
const createWorld = () => {
  const onMachine = { revoked: new Set<string>(), allowed: new Set<string>() };
  const onServer = { revoked: new Set<string>(), active: new Set<string>() };
  let isSignedIn = true;
  let keys = 0;
  let current: DeviceKey | null = null;
  const refuse = (code: string) => {
    const isSession = code === IdentityErrorCode.Unauthenticated;
    throw new ServerRefused(isSession ? 401 : 409, code);
  };

  const store = {
    provide: async () => {
      current ??= {
        id: `device ${++keys}`,
        publicKey: `device ${keys}`,
        sign: async () => '',
      };
      return current;
    },
    discard: async () => {
      current = null;
    },
  } as unknown as DeviceStore;
  const server = {
    authorizeDevice: vi.fn<LinkServer['authorizeDevice']>(async (key) => {
      if (!isSignedIn) refuse(IdentityErrorCode.Unauthenticated);
      if (onServer.revoked.has(key)) refuse(LinksErrorCode.DeviceRevoked);
      onServer.active.add(key);
      if (!onMachine.revoked.has(key)) onMachine.allowed.add(key);
    }),
    openLink: vi.fn<LinkServer['openLink']>(async (_, { deviceId }) => {
      if (!isSignedIn) refuse(IdentityErrorCode.Unauthenticated);
      if (!onServer.active.has(deviceId)) refuse(LinksErrorCode.DeviceNotFound);
      if (onMachine.revoked.has(deviceId)) {
        onServer.active.delete(deviceId);
        onServer.revoked.add(deviceId);
        if (endsSessions) isSignedIn = false;
        return refused(LinkRefusal.DeviceRevoked);
      }
      return onMachine.allowed.has(deviceId)
        ? accepted
        : refused(LinkRefusal.DeviceUnknown);
    }),
  };
  let endsSessions = false;
  return {
    onMachine,
    onServer,
    server,
    endSessions: () => (endsSessions = true),
    signIn: () => (isSignedIn = true),
    connect: () =>
      exchange(
        {
          server: server as unknown as LinkServer,
          store,
          accountId: 'account',
          machine: { id: 'machine', publicKey: 'key' },
        },
        crypto.randomUUID(),
        'offer',
      ),
  };
};

it('introduces a new device once', async () => {
  const { connect, server } = createWorld();
  expect((await connect()).answer).toEqual(accepted);
  await connect();
  expect(server.authorizeDevice).toHaveBeenCalledOnce();
});

it.each([
  ['the server has it as an active one', true],
  ['the server does not know it', false],
])(
  'gets a new key instead of the one revoked on the machine, %s',
  async (_, isActive) => {
    const { connect, onMachine, onServer } = createWorld();
    await connect();
    onMachine.allowed.clear();
    onMachine.revoked.add('device 1');
    if (!isActive) onServer.active.clear();

    const { answer, device } = await connect();
    expect(answer).toEqual(accepted);
    expect(device.id).toBe('device 2');
  },
);

it('lets a revoked device back only after it has signed in again', async () => {
  const { connect, onMachine, endSessions, signIn, server } = createWorld();
  await connect();
  onMachine.allowed.clear();
  onMachine.revoked.add('device 1');
  endSessions();

  const signedOut = { failure: { problem: LinkProblem.SignedOut } };
  await expect(connect()).rejects.toMatchObject(signedOut);
  await expect(connect()).rejects.toMatchObject(signedOut);
  expect(onMachine.allowed.size).toBe(0);

  signIn();
  expect((await connect()).device.id).toBe('device 2');
  expect(server.authorizeDevice).toHaveBeenLastCalledWith('device 2');
});

it('takes any 401 for an ended session', async () => {
  const { connect, server } = createWorld();
  server.openLink.mockRejectedValue(new ServerRefused(401, 'SESSION_ENDED'));
  await expect(connect()).rejects.toMatchObject({
    failure: { problem: LinkProblem.SignedOut },
  });
});

it('does not go on forever', async () => {
  const { connect, server } = createWorld();
  server.openLink.mockResolvedValue(refused(LinkRefusal.DeviceRevoked));
  expect((await connect()).answer).toEqual(refused(LinkRefusal.DeviceRevoked));
  expect(server.openLink.mock.calls.length).toBeLessThan(5);
});

it('names the busy port', () => {
  expect(
    toRefusal({
      status: 'refused',
      reason: LinkRefusal.UdpPortBusy,
      udpPort: 41_000,
      protocolVersion: LINK_PROTOCOL_VERSION,
    }).failure,
  ).toEqual({
    problem: LinkProblem.MachineUdpPortBusy,
    machineUdpPort: 41_000,
  });
});
