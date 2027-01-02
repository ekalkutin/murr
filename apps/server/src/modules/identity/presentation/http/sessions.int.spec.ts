import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto';

import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { API_PREFIX } from '@murr/contracts/server/address';
import {
  IdentityApi,
  IdentityErrorCode,
  newDeviceSchema,
  type AccountDto,
} from '@murr/contracts/server/identity';
import { LinksApi } from '@murr/contracts/server/links';

import { createApp } from '../../../../../test/create-app.js';
import { AccountId, UnitOfWork } from '../../../../shared/kernel/index.js';
import { SessionRepository } from '../../application/ports/index.js';

const password = 'correct horse';
const chromeOnWindows =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const safariOnIphone =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';

let app: NestExpressApplication;
let url: string;
let email: string;

/** Хранит cookie, как браузер. */
class Browser {
  public cookies = new Map<string, string>();

  constructor(
    private readonly userAgent = chromeOnWindows,
    private readonly address = `203.0.113.${Math.ceil(Math.random() * 250)}`,
  ) {}

  public async request(method: string, path: string, body?: object) {
    const response = await fetch(`${url}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': this.userAgent,
        'X-Forwarded-For': this.address,
        cookie: [...this.cookies].map((pair) => pair.join('=')).join('; '),
      },
      body: body && JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(';')[0]!.split('=') as [
        string,
        string,
      ];
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
    return response;
  }

  public signUp() {
    return this.request('POST', IdentityApi.SignUp, { email, password });
  }

  public signIn(attempt = password) {
    return this.request('POST', IdentityApi.SignIn, {
      email,
      password: attempt,
    });
  }

  public async me() {
    const response = await this.request('GET', IdentityApi.Me);
    const body = (await response.json()) as { code?: string };
    return body.code ?? response.status;
  }

  public async newDevices() {
    const response = await this.request('GET', IdentityApi.NewDevices);
    return newDeviceSchema.array().parse(await response.json());
  }

  public answer(path: string, sessionId: string) {
    return this.request('POST', path.replace(':sessionId', sessionId));
  }

  public copy(): Browser {
    const copy = new Browser();
    copy.cookies = new Map(this.cookies);
    return copy;
  }
}

beforeAll(async () => {
  app = await createApp();
  url = `${await app.getUrl()}${API_PREFIX}`;
});
beforeEach(() => {
  email = `${randomUUID()}@murr.run`;
});
afterAll(() => app.close());

it('takes the session away on sign-out, not only the cookie', async () => {
  const browser = new Browser();
  await browser.signUp();
  const stolen = browser.copy();

  await browser.request('POST', IdentityApi.SignOut);

  expect(await stolen.me()).toBe(IdentityErrorCode.SessionEnded);
  expect(await browser.me()).toBe(IdentityErrorCode.Unauthenticated);
});

it('leaves other devices signed in on sign-out', async () => {
  const first = new Browser();
  const second = new Browser();
  await first.signUp();
  await second.signIn();

  await first.request('POST', IdentityApi.SignOut);

  expect(await second.me()).toBe(200);
});

it('ends the previous session of a browser that signs in again', async () => {
  const browser = new Browser();
  await browser.signUp();
  const stolen = browser.copy();

  await browser.signIn();

  expect(await stolen.me()).toBe(IdentityErrorCode.SessionEnded);
  expect(await browser.me()).toBe(200);
});

it('signs out everywhere, this device as well', async () => {
  const first = new Browser();
  const second = new Browser();
  await first.signUp();
  await second.signIn();
  const stolen = first.copy();

  const response = await first.request('POST', IdentityApi.SignOutEverywhere);

  expect(response.status).toBe(204);
  expect(await first.me()).toBe(IdentityErrorCode.Unauthenticated);
  expect(await second.me()).toBe(IdentityErrorCode.SessionEnded);
  expect(await stolen.me()).toBe(IdentityErrorCode.SessionEnded);
  await first.signIn();
  expect(await first.me()).toBe(200);
  expect(await second.me()).toBe(IdentityErrorCode.SessionEnded);
});

it('does not touch sessions of another account', async () => {
  const stranger = new Browser();
  await stranger.signUp();
  email = `${randomUUID()}@murr.run`;
  const browser = new Browser();
  await browser.signUp();
  await new Browser(safariOnIphone).signIn();
  const [device] = await browser.newDevices();

  const disown = await stranger.answer(
    IdentityApi.DisownNewDevice,
    device!.sessionId,
  );
  await stranger.request('POST', IdentityApi.SignOutEverywhere);

  expect(disown.status).toBe(404);
  expect(await browser.me()).toBe(200);
});

const signOldCookie = async (
  account: AccountDto,
  ageDays: number,
): Promise<string> =>
  new JwtService({ secret: process.env.JWT_SECRET! }).signAsync(
    { sub: account.id, iat: Math.floor(Date.now() / 1000) - ageDays * 86_400 },
    { expiresIn: '30d' },
  );

/** Вход, который начался до того, как сервер стал их хранить. */
const signInLongAgo = async (ageDays = 3): Promise<Browser> => {
  const response = await new Browser().signUp();
  const account = (await response.json()) as AccountDto;
  const browser = new Browser();
  browser.cookies.set('murr_session', await signOldCookie(account, ageDays));
  return browser;
};

it('keeps those who signed in before sessions were stored', async () => {
  const browser = await signInLongAgo();
  const [oldCookie] = browser.cookies.values();

  const answers = await Promise.all([browser.me(), browser.copy().me()]);

  expect(answers).toEqual([200, 200]);
  expect(browser.cookies.get('murr_session')).not.toBe(oldCookie);
  expect(await browser.me()).toBe(200);
});

it('can take such a session away too', async () => {
  const browser = await signInLongAgo();
  const stolen = browser.copy();
  await browser.me();

  await browser.request('POST', IdentityApi.SignOut);

  expect(await stolen.me()).toBe(IdentityErrorCode.SessionEnded);
});

it('refuses such a session if it was never seen before signing out everywhere', async () => {
  const forgotten = await signInLongAgo();
  const browser = new Browser();
  await browser.signIn();

  await browser.request('POST', IdentityApi.SignOutEverywhere);

  expect(await forgotten.me()).toBe(IdentityErrorCode.SessionEnded);
});

it('does not let anyone in by the cookie of a known browser', async () => {
  const browser = new Browser();
  await browser.signUp();
  const intruder = new Browser();
  intruder.cookies.set(
    'murr_session',
    browser.cookies.get('murr_known_browser')!,
  );

  expect(await intruder.me()).toBe(IdentityErrorCode.Unauthenticated);
});

it('tells earlier devices about a new one, by its browser and system', async () => {
  const desktop = new Browser();
  await desktop.signUp();
  const phone = new Browser(safariOnIphone);

  await phone.signIn();

  expect(await desktop.newDevices()).toEqual([
    {
      sessionId: expect.any(String),
      browser: 'Safari',
      system: 'iPhone',
      signedInAt: expect.any(String),
    },
  ]);
});

it('still tells about a device that has already signed out', async () => {
  const desktop = new Browser();
  await desktop.signUp();
  const phone = new Browser(safariOnIphone);
  await phone.signIn();

  await phone.request('POST', IdentityApi.SignOut);

  expect(await desktop.newDevices()).toHaveLength(1);
});

it('says nothing about a browser that has signed in before', async () => {
  const desktop = new Browser();
  const phone = new Browser(safariOnIphone);
  await desktop.signUp();
  await phone.signIn();
  const [device] = await desktop.newDevices();
  await desktop.answer(IdentityApi.ConfirmNewDevice, device!.sessionId);
  await phone.request('POST', IdentityApi.SignOut);

  await phone.signIn();

  expect(await desktop.newDevices()).toEqual([]);
});

it('goes on asking other devices after one has confirmed', async () => {
  const first = new Browser();
  const second = new Browser();
  await first.signUp();
  await second.signIn();
  const phone = new Browser(safariOnIphone);
  await phone.signIn();
  const device = (await second.newDevices()).at(-1);

  await second.answer(IdentityApi.ConfirmNewDevice, device!.sessionId);

  expect(await second.newDevices()).toEqual([]);
  expect(
    (await first.newDevices()).map(({ sessionId }) => sessionId),
  ).toContain(device!.sessionId);
});

it('disowns a device: everyone is out, the one who asked as well', async () => {
  const owner = new Browser();
  const other = new Browser();
  const stranger = new Browser(safariOnIphone);
  await owner.signUp();
  await other.signIn();
  await stranger.signIn();
  const stolen = owner.copy();
  const devices = await owner.newDevices();

  const response = await owner.answer(
    IdentityApi.DisownNewDevice,
    devices.at(-1)!.sessionId,
  );

  expect(response.status).toBe(204);
  expect(await owner.me()).toBe(IdentityErrorCode.Unauthenticated);
  for (const browser of [other, stranger, stolen])
    expect(await browser.me()).toBe(IdentityErrorCode.SessionEnded);
  await owner.signIn();
  expect(await owner.newDevices()).toEqual([]);
});

it('asks again if the disowned device comes back with the password', async () => {
  const owner = new Browser();
  const stranger = new Browser(safariOnIphone);
  await owner.signUp();
  await stranger.signIn();
  const [device] = await owner.newDevices();
  await owner.answer(IdentityApi.DisownNewDevice, device!.sessionId);
  await owner.signIn();

  await stranger.signIn();

  expect(await owner.newDevices()).toHaveLength(1);
});

const idsOf = async (browser: Browser): Promise<string[]> =>
  (await browser.newDevices()).map(({ sessionId }) => sessionId);

/** Отвечает «Это я» на все вопросы. */
const confirmAll = async (browser: Browser): Promise<void> => {
  for (const sessionId of await idsOf(browser))
    await browser.answer(IdentityApi.ConfirmNewDevice, sessionId);
};

it('tells at sign-in who came while the owner was out', async () => {
  const owner = new Browser();
  await owner.signUp();
  await owner.request('POST', IdentityApi.SignOut);
  await new Browser(safariOnIphone).signIn();

  await owner.signIn();

  expect(await owner.newDevices()).toMatchObject([{ system: 'iPhone' }]);
});

it('tells at sign-in who came right after signing out everywhere', async () => {
  const owner = new Browser();
  await owner.signUp();
  await owner.request('POST', IdentityApi.SignOutEverywhere);
  await new Browser(safariOnIphone).signIn();

  await owner.signIn();

  expect(await owner.newDevices()).toMatchObject([{ system: 'iPhone' }]);
});

it('tells about a device that has signed in twice while the owner was out', async () => {
  const owner = new Browser();
  const stranger = new Browser(safariOnIphone);
  await owner.signUp();
  await owner.request('POST', IdentityApi.SignOut);
  await stranger.signIn();
  await stranger.request('POST', IdentityApi.SignOut);
  await stranger.signIn();

  await owner.signIn();

  expect(await owner.newDevices()).toHaveLength(1);
});

it('tells about a device that was out when the owner came and then returned', async () => {
  const owner = new Browser();
  const stranger = new Browser(safariOnIphone);
  await owner.signUp();
  await owner.request('POST', IdentityApi.SignOut);
  await stranger.signIn();
  await stranger.request('POST', IdentityApi.SignOut);
  await owner.signIn();
  expect(await owner.newDevices()).toEqual([]);

  await stranger.signIn();

  expect(await owner.newDevices()).toHaveLength(1);
});

it('goes on telling about a device that signs out after the owner has come', async () => {
  const owner = new Browser();
  const stranger = new Browser(safariOnIphone);
  await owner.signUp();
  await owner.request('POST', IdentityApi.SignOut);
  await stranger.signIn();
  await owner.signIn();

  await stranger.request('POST', IdentityApi.SignOut);

  expect(await owner.newDevices()).toHaveLength(1);
});

it('tells the owner even if the strangers have confirmed each other', async () => {
  const owner = new Browser();
  const strangers = [new Browser(safariOnIphone), new Browser(safariOnIphone)];
  await owner.signUp();
  await owner.request('POST', IdentityApi.SignOut);
  for (const stranger of strangers) await stranger.signIn();
  for (const stranger of strangers) await confirmAll(stranger);

  await owner.signIn();

  expect(await owner.newDevices()).toHaveLength(2);
});

it('does not ask at sign-in about what this browser has confirmed', async () => {
  const owner = new Browser();
  await owner.signUp();
  await new Browser(safariOnIphone).signIn();
  await confirmAll(owner);

  await owner.request('POST', IdentityApi.SignOut);
  await owner.signIn();
  expect(await owner.newDevices()).toEqual([]);

  await owner.signIn();
  expect(await owner.newDevices()).toEqual([]);
});

it('asks a new device about those who are still signed in', async () => {
  const gone = new Browser();
  const desktop = new Browser();
  const phone = new Browser(safariOnIphone);
  await gone.signUp();
  await desktop.signIn();
  await gone.request('POST', IdentityApi.SignOut);

  await phone.signIn();

  expect(await phone.newDevices()).toMatchObject([{ system: 'Windows' }]);
});

const race = async (run: () => Promise<void>, times = 40): Promise<void> => {
  for (let count = 0; count < times; count++) {
    email = `${randomUUID()}@murr.run`;
    await run();
  }
};

it('lets nobody stay when two devices end all sessions at once', async () => {
  let left = 0;

  await race(async () => {
    const owner = new Browser();
    const stranger = new Browser();
    await stranger.signUp();
    await owner.signIn();
    const [device] = await stranger.newDevices();

    await Promise.all([
      owner.request('POST', IdentityApi.SignOutEverywhere),
      stranger.answer(IdentityApi.DisownNewDevice, device!.sessionId),
    ]);

    for (const browser of [owner, stranger])
      if ((await browser.me()) === 200) left++;
  });

  expect(left).toBe(0);
});

it('makes sign-ins and endings of all sessions wait for each other', async () => {
  const owner = new Browser();
  const other = new Browser();
  const account = (await (await owner.signUp()).json()) as AccountDto;
  await other.signIn();
  const [device] = await owner.newDevices();
  const finished: string[] = [];
  const pending: Promise<unknown>[] = [];
  const follow = (name: string, response: Promise<unknown>) =>
    pending.push(response.then(() => finished.push(name)));

  await app.get(UnitOfWork).run(async () => {
    await app.get(SessionRepository).lockByAccount(new AccountId(account.id));
    follow('sign-in', new Browser().signIn());
    follow(
      'disown',
      owner.answer(IdentityApi.DisownNewDevice, device!.sessionId),
    );
    follow('everywhere', other.request('POST', IdentityApi.SignOutEverywhere));
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    expect(finished).toEqual([]);
  });

  await Promise.all(pending);
  expect(finished).toHaveLength(3);
});

const guess = (browser: Browser, times: number) =>
  Promise.all(
    Array.from({ length: times }, async () => {
      const response = await browser.signIn('wrong password');
      return response.status;
    }),
  );

it('limits guesses from one address, even at once', async () => {
  await new Browser().signUp();

  const statuses = await guess(new Browser('', '198.51.100.1'), 30);

  expect(statuses.filter((status) => status === 401)).toHaveLength(20);
  expect(statuses.filter((status) => status === 429)).toHaveLength(10);
});

it('does not count successful sign-ins', async () => {
  const address = '198.51.100.2';
  await new Browser().signUp();

  for (let count = 0; count < 25; count++)
    expect((await new Browser('', address).signIn()).status).toBe(200);
});

it('lets the owner in while strangers guess the password', async () => {
  const owner = new Browser();
  await owner.signUp();
  await owner.request('POST', IdentityApi.SignOut);
  for (const last of [3, 4, 5])
    await guess(new Browser('', `198.51.100.${last}`), 20);

  const late = await guess(new Browser('', '198.51.100.6'), 5);
  const known = await owner.signIn();
  const unknown = await new Browser('', '198.51.100.7').signIn();

  expect(late.filter((status) => status === 401)).toHaveLength(1);
  expect(known.status).toBe(200);
  expect(unknown.status).toBe(200);
});

it('limits guesses in a known browser as well', async () => {
  const browser = new Browser();
  await browser.signUp();

  const statuses = await guess(browser, 15);

  expect(statuses.filter((status) => status === 429)).toHaveLength(5);
});

it('tells how long to wait', async () => {
  await new Browser().signUp();
  const browser = new Browser('', '198.51.100.8');
  await guess(browser, 20);

  const response = await browser.signIn();

  expect(await response.json()).toMatchObject({
    code: IdentityErrorCode.TooManyAttempts,
    params: { minutes: 1 },
  });
});

it('ignores an address that the client has made up', async () => {
  await new Browser().signUp();
  const statuses: number[] = [];
  for (let count = 0; count < 25; count++) {
    const spoofed = new Browser('', `192.0.2.${count}, 198.51.100.9`);
    statuses.push((await spoofed.signIn('wrong password')).status);
  }

  expect(statuses.filter((status) => status === 429)).toHaveLength(5);
});

const authorize = (browser: Browser) => {
  const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const der = publicKey.export({ format: 'der', type: 'spki' });
  return {
    deviceId: createHash('sha256').update(der).digest('base64url'),
    response: browser.request('POST', LinksApi.AuthorizeDevice, {
      publicKey: der.toString('base64'),
    }),
  };
};

it('does not let an ended session add a device', async () => {
  const browser = new Browser();
  await browser.signUp();
  const stolen = browser.copy();
  await browser.request('POST', IdentityApi.SignOut);

  expect((await authorize(stolen).response).status).toBe(401);
});

it('ends the session of a revoked device', async () => {
  const owner = new Browser();
  const lost = new Browser();
  await owner.signUp();
  await lost.signIn();
  const { deviceId, response } = authorize(lost);
  await response;

  await owner.request(
    'DELETE',
    LinksApi.RevokeDevice.replace(':deviceId', deviceId),
  );

  expect(await lost.me()).toBe(IdentityErrorCode.SessionEnded);
  expect((await authorize(lost).response).status).toBe(401);
  expect(await owner.me()).toBe(200);
});

it('limits how often devices are added', async () => {
  const browser = new Browser();
  await browser.signUp();

  const statuses = await Promise.all(
    Array.from({ length: 15 }, async () => {
      return (await authorize(browser).response).status;
    }),
  );

  expect(statuses.filter((status) => status === 200)).toHaveLength(10);
  expect(statuses.filter((status) => status === 429)).toHaveLength(5);
});

it('keeps extending a session that is in use', async () => {
  const browser = new Browser();
  await browser.signUp();
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 20 * 86_400_000 });
  try {
    expect(await browser.me()).toBe(200);
    vi.setSystemTime(Date.now() + 20 * 86_400_000);
    expect(await browser.me()).toBe(200);
  } finally {
    vi.useRealTimers();
  }
});
