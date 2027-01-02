import {
  generateKeyPairSync,
  randomUUID,
  sign,
  type KeyObject,
} from 'node:crypto';

import { Logger, type INestApplication } from '@nestjs/common';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { WebSocket } from 'ws';

import {
  LINK_PROTOCOL_VERSION,
  LinkRefusal,
  PortMapping,
  type LinkAnswerDto,
  type LinkOfferDto,
} from '@murr/contracts/daemon/links';
import { API_PREFIX } from '@murr/contracts/server/address';
import { apiErrorSchema } from '@murr/contracts/server/errors';
import {
  accountSchema,
  IdentityApi,
  newDeviceSchema,
} from '@murr/contracts/server/identity';
import {
  authorizedDeviceSchema,
  LinksApi,
  LinksErrorCode,
} from '@murr/contracts/server/links';
import {
  DaemonEvent,
  MACHINE_PROTOCOL_VERSION,
  machineAuthenticationText,
  MachinesApi,
  MachinesErrorCode,
  pairedMachineSchema,
  ServerEvent,
  serverEventSchema,
  type DaemonEventDto,
  type MachineDevicesDto,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import { createApp } from '../../../../test/create-app.js';
import { AccountId, UnitOfWork } from '../../../shared/kernel/index.js';
import { EndExpiredSessionsUseCase } from '../../identity/application/use-cases/index.js';
import { DeviceRepository } from '../application/ports/index.js';
import { Device } from '../domain/entities/index.js';

let app: INestApplication;
let url: string;
let cookie: string;
let email: string;
const sockets: WebSocket[] = [];

const request = (
  method: string,
  path: string,
  body?: object,
  session = cookie,
) =>
  fetch(`${url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', cookie: session },
    body: body && JSON.stringify(body),
  });

const password = 'correct horse';

const sessionOf = (response: Response): string =>
  response.headers.getSetCookie()[0]!.split(';')[0]!;

const signUp = async (newEmail = `${randomUUID()}@murr.run`) =>
  sessionOf(
    await request(
      'POST',
      IdentityApi.SignUp,
      { email: newEmail, password },
      '',
    ),
  );

/** Ещё одно устройство того же аккаунта. */
const signIn = async () =>
  sessionOf(await request('POST', IdentityApi.SignIn, { email, password }, ''));

const errorCodeOf = async (response: Response) =>
  apiErrorSchema.parse(await response.json()).code;

const createKey = () =>
  generateKeyPairSync('ec', { namedCurve: 'P-256' })
    .publicKey.export({ format: 'der', type: 'spki' })
    .toString('base64');

const authorize = (publicKey: string, session = cookie) =>
  request('POST', LinksApi.AuthorizeDevice, { publicKey }, session);

const authorizeNew = async (session = cookie) => {
  const publicKey = createKey();
  const response = await authorize(publicKey, session);
  const { deviceId } = authorizedDeviceSchema.parse(await response.json());
  return { publicKey, deviceId };
};

const revoke = (deviceId: string, session = cookie) =>
  request(
    'DELETE',
    LinksApi.RevokeDevice.replace(':deviceId', deviceId),
    undefined,
    session,
  );

const pair = async () => {
  const created = await request('POST', MachinesApi.CreatePairingCode);
  const { code } = (await created.json()) as { code: string };
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const response = await request('POST', MachinesApi.Pair, {
    code,
    name: 'Laptop',
    publicKey: publicKey
      .export({ format: 'der', type: 'spki' })
      .toString('base64'),
  });
  const { machineId } = pairedMachineSchema.parse(await response.json());
  return { machineId, privateKey };
};

const connect = async (machine: {
  machineId: string;
  privateKey: KeyObject;
}) => {
  const { machineId, privateKey } = machine;
  const socket = new WebSocket(
    `${url.replace('http', 'ws')}${MachinesApi.Connect}`,
  );
  sockets.push(socket);
  const events: ServerEventDto[] = [];
  const send = (event: DaemonEventDto) => socket.send(JSON.stringify(event));
  let answer: ((offer: LinkOfferDto) => LinkAnswerDto) | null = null;

  socket.on('message', (data) => {
    const event = serverEventSchema.parse(JSON.parse(String(data)));
    events.push(event);
    if (event.event === ServerEvent.Challenge)
      send({
        event: DaemonEvent.Authenticate,
        data: {
          protocolVersion: MACHINE_PROTOCOL_VERSION,
          machineId,
          signature: sign(
            null,
            Buffer.from(machineAuthenticationText(machineId, event.data.nonce)),
            privateKey,
          ).toString('base64'),
          version: '1.0.0',
          updateStatus: null,
        },
      });
    if (event.event === ServerEvent.OpenLink && answer)
      send({
        event: DaemonEvent.AnswerLink,
        data: {
          requestId: event.data.requestId,
          answer: answer(event.data.offer),
        },
      });
  });

  const devices = (): MachineDevicesDto | undefined =>
    events.findLast((event) => event.event === ServerEvent.Devices)?.data;
  await vi.waitFor(() => expect(devices()).toBeDefined());
  return {
    socket,
    devices,
    answerWith: (next: (offer: LinkOfferDto) => LinkAnswerDto) =>
      (answer = next),
  };
};

const createOffer = (deviceId: string): LinkOfferDto => ({
  protocolVersion: LINK_PROTOCOL_VERSION,
  sessionId: randomUUID(),
  deviceId,
  sdp: 'v=0 offer',
});

const open = (machineId: string, offer: object, session = cookie) =>
  request(
    'POST',
    LinksApi.Open.replace(':machineId', machineId),
    offer,
    session,
  );

const accepted: LinkAnswerDto = {
  status: 'accepted',
  sdp: 'v=0 answer',
  network: {
    hasExternalAddress: true,
    portMapping: PortMapping.Stable,
    isPublic: false,
    udpPort: null,
  },
};

beforeAll(async () => {
  app = await createApp();
  url = `${await app.getUrl()}${API_PREFIX}`;
});
beforeEach(async () => {
  email = `${randomUUID()}@murr.run`;
  cookie = await signUp(email);
});
afterEach(() => sockets.splice(0).forEach((socket) => socket.terminate()));
afterAll(() => app.close());

describe('devices', () => {
  it('introduces a new device to every machine before answering', async () => {
    const first = await connect(await pair());
    const second = await connect(await pair());

    const { publicKey } = await authorizeNew();

    await vi.waitFor(() => {
      for (const machine of [first, second])
        expect(machine.devices()).toEqual({
          publicKeys: [publicKey],
          revokedDeviceIds: [],
        });
    });
  });

  it('tells a machine that was offline about a revoked device', async () => {
    const machine = await pair();
    const kept = await authorizeNew();
    const lost = await authorizeNew(await signIn());

    await revoke(lost.deviceId);

    expect((await connect(machine)).devices()).toEqual({
      publicKeys: [kept.publicKey],
      revokedDeviceIds: [lost.deviceId],
    });
  });

  it('never lets a revoked key back', async () => {
    const { publicKey, deviceId } = await authorizeNew(await signIn());
    await revoke(deviceId);

    const response = await authorize(publicKey);

    expect(response.status).toBe(409);
    expect(await errorCodeOf(response)).toBe(LinksErrorCode.DeviceRevoked);
  });

  it('keeps devices of accounts apart', async () => {
    const machine = await connect(await pair());
    const { publicKey, deviceId } = await authorizeNew();
    const stranger = await signUp();

    expect((await revoke(deviceId, stranger)).status).toBe(204);
    expect((await authorize(publicKey, stranger)).status).toBe(409);
    expect((await authorize(createKey(), stranger)).status).toBe(200);

    await vi.waitFor(() =>
      expect(machine.devices()?.publicKeys).toEqual([publicKey]),
    );
  });

  it('revokes the device seen least recently when there are too many', async () => {
    const machine = await connect(await pair());
    const first = await authorizeNew();
    const lost = await signIn();
    const second = await authorizeNew(lost);
    await authorize(first.publicKey);

    for (let count = 0; count < 19; count++) await authorizeNew(await signIn());

    await vi.waitFor(() => {
      expect(machine.devices()?.publicKeys).toHaveLength(20);
      expect(machine.devices()?.publicKeys).toContain(first.publicKey);
      expect(machine.devices()?.revokedDeviceIds).toEqual([second.deviceId]);
    });
    expect((await authorize(createKey(), lost)).status).toBe(401);
  });

  it('does not push out a device that opens links', async () => {
    const machine = await pair();
    (await connect(machine)).answerWith(() => accepted);
    const used = await authorizeNew();
    const forgotten = await authorizeNew(await signIn());
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * 3_600_000 });
    try {
      await open(machine.machineId, createOffer(used.deviceId));
      for (let count = 0; count < 19; count++)
        await authorizeNew(await signIn());
    } finally {
      vi.useRealTimers();
    }

    expect((await authorize(used.publicKey)).status).toBe(200);
    expect(
      await errorCodeOf(await authorize(forgotten.publicKey, cookie)),
    ).toBe(LinksErrorCode.DeviceRevoked);
  });

  it('replaces the key of a browser that has lost it', async () => {
    const machine = await connect(await pair());
    const lost = await authorizeNew();

    const current = await authorizeNew();

    await vi.waitFor(() =>
      expect(machine.devices()).toEqual({
        publicKeys: [current.publicKey],
        revokedDeviceIds: [lost.deviceId],
      }),
    );
  });

  it.each([
    ['signs out', IdentityApi.SignOut],
    ['signs out everywhere', IdentityApi.SignOutEverywhere],
  ])('revokes the device when it %s', async (_, path) => {
    const offline = await pair();
    const online = await connect(await pair());
    const { deviceId } = await authorizeNew();

    await request('POST', path);

    const revoked = { publicKeys: [], revokedDeviceIds: [deviceId] };
    await vi.waitFor(() => expect(online.devices()).toEqual(revoked));
    expect((await connect(offline)).devices()).toEqual(revoked);
  });

  it('revokes the devices of everyone when a sign-in is disowned', async () => {
    const machine = await connect(await pair());
    const own = await authorizeNew();
    const other = await authorizeNew(await signIn());
    const response = await request('GET', IdentityApi.NewDevices);
    const [device] = newDeviceSchema.array().parse(await response.json());

    await request(
      'POST',
      IdentityApi.DisownNewDevice.replace(':sessionId', device!.sessionId),
    );

    await vi.waitFor(() => expect(machine.devices()?.publicKeys).toEqual([]));
    expect(machine.devices()?.revokedDeviceIds.toSorted()).toEqual(
      [own.deviceId, other.deviceId].toSorted(),
    );
  });

  it('does not let a signed-out device to a machine paired again', async () => {
    const lost = await signIn();
    const { publicKey } = await authorizeNew(lost);
    const { machineId } = await pair();
    await request('POST', IdentityApi.SignOutEverywhere);
    cookie = await signIn();
    await request(
      'DELETE',
      MachinesApi.Unpair.replace(':machineId', machineId),
    );

    const again = await connect(await pair());

    expect((await authorize(publicKey, lost)).status).toBe(401);
    expect((await authorize(createKey(), lost)).status).toBe(401);
    expect(again.devices()?.publicKeys).toEqual([]);
  });

  it('revokes the device of a session that has expired', async () => {
    const machine = await connect(await pair());
    const { deviceId } = await authorizeNew();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 31 * 86_400_000 });
    try {
      await app.get(EndExpiredSessionsUseCase).execute();
    } finally {
      vi.useRealTimers();
    }

    await vi.waitFor(() =>
      expect(machine.devices()).toEqual({
        publicKeys: [],
        revokedDeviceIds: [deviceId],
      }),
    );
  });

  it('forgets the oldest revoked devices when there are too many', async () => {
    const response = await request('GET', IdentityApi.Me);
    const { id } = accountSchema.parse(await response.json());
    const devices = app.get(DeviceRepository);
    const revoked = Array.from({ length: 1005 }, (_, index) =>
      Device.reconstitute({
        ownerId: id,
        publicKey: createKey(),
        sessionId: null,
        seenAt: new Date(index),
        revokedAt: new Date(index),
      }),
    );
    await app.get(UnitOfWork).run(async () => {
      for (const device of revoked) await devices.save(device);
    });

    await authorizeNew();

    const ids = await devices.findRevokedIds(new AccountId(id));
    expect(ids).toHaveLength(1000);
    expect(ids).toContain(revoked.at(-1)!.id);
    expect(ids).not.toContain(revoked[0]!.id);
  });

  it('rejects a key it cannot use', async () => {
    const response = await authorize('bm90IGEga2V5');

    expect(await errorCodeOf(response)).toBe(LinksErrorCode.DeviceKeyInvalid);
  });
});

describe('opening a link', () => {
  it('passes the offer to the machine and its answer back', async () => {
    const machine = await pair();
    const { deviceId } = await authorizeNew();
    const received: LinkOfferDto[] = [];
    (await connect(machine)).answerWith((offer) => {
      received.push(offer);
      return accepted;
    });
    const offer = createOffer(deviceId);

    const response = await open(machine.machineId, offer);

    expect(await response.json()).toEqual(accepted);
    expect(received).toEqual([offer]);
  });

  it('writes neither the offer nor the answer to the log', async () => {
    const machine = await pair();
    const { deviceId } = await authorizeNew();
    (await connect(machine)).answerWith(() => accepted);
    const written: string[] = [];
    Logger.overrideLogger({
      log: (...parts: unknown[]) => written.push(JSON.stringify(parts)),
      warn: (...parts: unknown[]) => written.push(JSON.stringify(parts)),
      error: (...parts: unknown[]) => written.push(JSON.stringify(parts)),
    });

    await open(machine.machineId, createOffer(deviceId));
    Logger.overrideLogger(false);

    expect(written.join()).not.toContain('v=0');
  });

  it('says that the machine is offline', async () => {
    const { machineId } = await pair();
    const { deviceId } = await authorizeNew();

    const response = await open(machineId, createOffer(deviceId));

    expect(await errorCodeOf(response)).toBe(MachinesErrorCode.MachineOffline);
  });

  it('does not wait for a silent machine forever', async () => {
    const machine = await pair();
    const { deviceId } = await authorizeNew();
    await connect(machine);

    const response = await open(machine.machineId, createOffer(deviceId));

    expect(await errorCodeOf(response)).toBe(
      LinksErrorCode.MachineNotAnswering,
    );
  });

  it('opens nothing for a stranger, a revoked device or without a session', async () => {
    const machine = await pair();
    const daemon = await connect(machine);
    const answer = vi.fn<(offer: LinkOfferDto) => LinkAnswerDto>(
      () => accepted,
    );
    daemon.answerWith(answer);
    const { deviceId } = await authorizeNew();
    const offer = createOffer(deviceId);
    const stranger = await signUp();

    expect((await open(machine.machineId, offer, stranger)).status).toBe(404);
    expect((await open(machine.machineId, offer, '')).status).toBe(401);
    const other = await signIn();
    expect(await errorCodeOf(await open(machine.machineId, offer, other))).toBe(
      LinksErrorCode.DeviceNotFound,
    );
    await revoke(deviceId, other);
    expect((await open(machine.machineId, offer)).status).toBe(401);
    expect(answer).not.toHaveBeenCalled();
  });

  it("does not let an own device to another account's machine", async () => {
    const machine = await pair();
    const answer = vi.fn<() => LinkAnswerDto>(() => accepted);
    (await connect(machine)).answerWith(answer);
    const stranger = await signUp();
    const { deviceId } = await authorizeNew(stranger);

    const response = await open(
      machine.machineId,
      createOffer(deviceId),
      stranger,
    );

    expect(await errorCodeOf(response)).toBe(MachinesErrorCode.MachineNotFound);
    expect(answer).not.toHaveBeenCalled();
  });

  it("does not let another account's device to an own machine", async () => {
    const machine = await pair();
    const answer = vi.fn<() => LinkAnswerDto>(() => accepted);
    (await connect(machine)).answerWith(answer);
    const { deviceId } = await authorizeNew(await signUp());

    const response = await open(machine.machineId, createOffer(deviceId));

    expect(await errorCodeOf(response)).toBe(LinksErrorCode.DeviceNotFound);
    expect(answer).not.toHaveBeenCalled();
  });

  it('believes a machine that remembers the device as revoked', async () => {
    const machine = await pair();
    const daemon = await connect(machine);
    const refusal: LinkAnswerDto = {
      status: 'refused',
      reason: LinkRefusal.DeviceRevoked,
      protocolVersion: LINK_PROTOCOL_VERSION,
    };
    daemon.answerWith(() => refusal);
    const { deviceId, publicKey } = await authorizeNew();

    const response = await open(machine.machineId, createOffer(deviceId));

    expect(await response.json()).toEqual(refusal);
    await vi.waitFor(() =>
      expect(daemon.devices()).toEqual({
        publicKeys: [],
        revokedDeviceIds: [deviceId],
      }),
    );
    // Without the password neither the old key nor a new one is let in.
    expect((await authorize(publicKey)).status).toBe(401);
    expect((await authorize(createKey())).status).toBe(401);

    cookie = await signIn();
    expect(await errorCodeOf(await authorize(publicKey))).toBe(
      LinksErrorCode.DeviceRevoked,
    );
    expect((await authorize(createKey())).status).toBe(200);
  });

  it('ignores an answer of another machine', async () => {
    const machine = await pair();
    const daemon = await connect(machine);
    const other = await connect(await pair());
    const { deviceId } = await authorizeNew();
    daemon.socket.on('message', (data) => {
      const event = serverEventSchema.parse(JSON.parse(String(data)));
      if (event.event !== ServerEvent.OpenLink) return;
      const { requestId } = event.data;
      other.socket.send(
        JSON.stringify({
          event: DaemonEvent.AnswerLink,
          data: { requestId, answer: { ...accepted, sdp: 'forged' } },
        }),
      );
    });

    const response = await open(machine.machineId, createOffer(deviceId));

    expect(await errorCodeOf(response)).toBe(
      LinksErrorCode.MachineNotAnswering,
    );
  });

  it('rejects an offer that is too large', async () => {
    const { machineId } = await pair();
    const { deviceId } = await authorizeNew();

    const response = await open(machineId, {
      ...createOffer(deviceId),
      sdp: 'v'.repeat(16_001),
    });

    expect(response.status).toBe(400);
  });
});

describe('a page of another origin', () => {
  it('cannot send a request: the browser asks first and is not allowed', async () => {
    const response = await fetch(`${url}${LinksApi.AuthorizeDevice}`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evil.example',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    });

    expect(response.headers.has('access-control-allow-origin')).toBe(false);
  });

  it('cannot pass a form off as a request of the app', async () => {
    const response = await fetch(`${url}${LinksApi.AuthorizeDevice}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', cookie },
      body: JSON.stringify({ publicKey: createKey() }),
    });

    expect(response.status).toBe(400);
  });
});
