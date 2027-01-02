import { beforeEach, expect, it, vi } from 'vitest';

import {
  LINK_PROTOCOL_VERSION,
  LinkCloseReason,
  linkProofText,
  LinkRole,
} from '@murr/contracts/daemon/links';

import {
  admitDevice,
  canVerifyMachine,
  deviceIdOf,
  proveDevice,
  VerificationFailed,
} from './authentication.ts';
import { MessageStream } from './message-stream.ts';
import {
  createChannelPair,
  createDevice,
  createMachine,
} from './testing/index.ts';

const LIMITS = { receiveBytes: 4096, unsentBytes: 1024 * 1024 };
const BINDING = 'dtls sha-256 AA sha-256 BB';

type Device = Awaited<ReturnType<typeof createDevice>>;
let device: Device;
let machine: Awaited<ReturnType<typeof createMachine>>;
let sessionId: string;

beforeEach(async () => {
  device = await createDevice();
  machine = await createMachine();
  sessionId = crypto.randomUUID();
});

const openChannel = () => {
  const pair = createChannelPair();
  return {
    device: new MessageStream(pair.device, LIMITS),
    machine: new MessageStream(pair.machine, LIMITS),
  };
};
const allowOnly = (allowed: Device) => (id: string) =>
  id === allowed.id ? allowed.publicKey : null;

const channel = (changes: object = {}) => ({
  sessionId,
  machine,
  channelBinding: BINDING,
  ...changes,
});

/** What each side came to. */
const verify = async ({
  deviceChannel = channel(),
  machineChannel = channel(),
  findKey = allowOnly(device),
  signAsMachine = machine.sign,
  signAsDevice = device,
}) => {
  const streams = openChannel();
  const closeOnError = (stream: MessageStream) => (error: unknown) => {
    stream.close();
    throw error;
  };
  const [proved, admitted] = await Promise.allSettled([
    proveDevice(streams.device, signAsDevice, deviceChannel).catch(
      closeOnError(streams.device),
    ),
    admitDevice(streams.machine, signAsMachine, findKey, machineChannel).catch(
      closeOnError(streams.machine),
    ),
  ]);
  return { proved, admitted, streams };
};

it('lets an allowed device and its machine recognize each other', async () => {
  const { proved, admitted } = await verify({});
  expect(proved.status).toBe('fulfilled');
  expect(admitted).toEqual({ status: 'fulfilled', value: device.id });
});

it('refuses a device that is not allowed', async () => {
  const { proved, admitted, streams } = await verify({ findKey: () => null });
  expect(admitted).toMatchObject({ reason: expect.any(VerificationFailed) });
  expect(proved.status).toBe('rejected');
  expect(streams.device.closeReason).toBe(LinkCloseReason.DeviceRefused);
});

it('refuses a device that was revoked during the check', async () => {
  let asked = 0;
  const { admitted } = await verify({
    findKey: () => (asked++ === 0 ? device.publicKey : null),
  });
  expect(admitted.status).toBe('rejected');
});

it('refuses somebody who only knows the id of the device', async () => {
  const thief = await createDevice();
  const { admitted } = await verify({
    signAsDevice: { ...thief, id: device.id },
  });
  expect(admitted.status).toBe('rejected');
});

it('shows a false machine to the device', async () => {
  const { proved } = await verify({
    signAsMachine: (await createMachine()).sign,
  });
  expect(proved).toMatchObject({ reason: expect.any(VerificationFailed) });
});

it.each([
  ['another channel', { channelBinding: 'dtls sha-256 AA sha-256 EVIL' }],
  ['another session', { sessionId: crypto.randomUUID() }],
])('does not pass the proof on to %s', async (_, changes) => {
  const { proved, admitted } = await verify({
    machineChannel: channel(changes),
  });
  expect([proved.status, admitted.status]).toEqual(['rejected', 'rejected']);
});

it('does not pass the proof on to another machine', async () => {
  const other = await createMachine();
  const { admitted } = await verify({
    machineChannel: channel({ machine: other }),
    signAsMachine: other.sign,
  });
  expect(admitted.status).toBe('rejected');
});

it('does not accept a recorded proof again', async () => {
  const first = openChannel();
  const admitted = admitDevice(
    first.machine,
    machine.sign,
    allowOnly(device),
    channel(),
  );
  const { nonce } = (await first.device.next()) as { nonce: string };
  const proof = {
    deviceId: device.id,
    nonce: btoa('n'.repeat(32)),
    signature: await device.sign(
      linkProofText(LinkRole.Device, {
        sessionId,
        machineId: machine.id,
        machinePublicKey: machine.publicKey,
        deviceId: device.id,
        machineNonce: nonce,
        deviceNonce: btoa('n'.repeat(32)),
        channelBinding: BINDING,
      }),
    ),
  };
  first.device.send(proof);
  expect(await admitted).toBe(device.id);

  const second = openChannel();
  const again = admitDevice(
    second.machine,
    machine.sign,
    allowOnly(device),
    channel(),
  );
  second.device.send(proof);
  await expect(again).rejects.toThrow(VerificationFailed);
  first.device.close();
});

it('does not take its own signature for the one of the machine', async () => {
  const streams = openChannel();
  const proved = proveDevice(streams.device, device, channel());
  streams.machine.send({
    protocolVersion: LINK_PROTOCOL_VERSION,
    nonce: btoa('n'.repeat(32)),
  });
  const { signature } = (await streams.machine.next()) as { signature: string };
  streams.machine.send({ signature });

  await expect(proved).rejects.toThrow(VerificationFailed);
  streams.device.close();
});

it.each([
  ['a chat command', { id: '1', command: 'subscribe' }],
  ['nothing useful', null],
  ['a proof without a signature', { deviceId: 'x', nonce: 'y' }],
])('tells nothing to a side that starts with %s', async (_, message) => {
  const streams = openChannel();
  const admitted = admitDevice(
    streams.machine,
    machine.sign,
    allowOnly(device),
    channel(),
  );
  await streams.device.next();
  streams.device.send(message);

  await expect(admitted).rejects.toThrow(VerificationFailed);
  await expect(streams.device.next()).rejects.toThrow('closed');
});

it('makes the id from the key', async () => {
  expect(device.id).toBe(await deviceIdOf(device.publicKey));
  expect(device.id).toMatch(/^[\w-]{43}$/);
});

it('knows whether this browser can verify a machine', async () => {
  expect(await canVerifyMachine()).toBe(true);

  const generateKey = vi.spyOn(crypto.subtle, 'generateKey');
  generateKey.mockRejectedValueOnce(
    new DOMException('Unrecognized name', 'NotSupportedError'),
  );
  expect(await canVerifyMachine()).toBe(false);
});
