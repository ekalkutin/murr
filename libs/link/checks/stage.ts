import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  chmod,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { chromium, type Browser, type Page } from 'playwright-core';

import type {
  ChatCommandDto,
  ChatEventDto,
} from '@murr/contracts/daemon/chats';

import type { LinkState } from '../src/client/index.ts';

export const SITE = 'http://198.51.100.1:8080';
/** The same computer, but another site for a browser. */
export const OTHER_SITE = 'http://203.0.113.1:8080';
const STUN_SERVERS = ['198.51.100.1:3478', '203.0.113.1:3478'];
const ROOT = join(import.meta.dirname, '../../..');
const DAEMON =
  process.env.CHECK_DAEMON ?? join(ROOT, 'apps/daemon/build/murr.js');

export const run = (command: string): string =>
  execFileSync('sh', ['-c', command], { encoding: 'utf8' });
export const nft = (namespace: string, rule: string): string =>
  run(`ip netns exec ${namespace} ${process.env.NFT ?? 'nft'} ${rule}`);

/** Runs SQL in the database of the server. */
export const sql = (query: string): string =>
  execFileSync(
    'curl',
    [
      '-sS',
      '--unix-socket',
      process.env.CHECK_DATABASE!,
      '-d',
      query,
      'http://database/',
    ],
    { encoding: 'utf8' },
  ).trim();

export const turnVpnOn = () =>
  run(
    'for half in 0.0.0.0/1 128.0.0.0/1; do ip -n machine route add $half via 10.8.0.1 dev eth9; done',
  );

export const until = async <T>(
  what: string,
  read: () =>
    Promise<T | null | undefined | false> | T | null | undefined | false,
  timeoutMs = 40_000,
): Promise<T> => {
  const limit = performance.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (performance.now() > limit) throw new Error(`Не дождались: ${what}`);
    await sleep(100);
  }
};

type Entry =
  | { at: number; type: 'state'; data: LinkState }
  | { at: number; type: 'event'; data: ChatEventDto };

/** One browser with the client library. */
export class Device {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  public api = <T>(method: string, path: string, body?: object) =>
    this.page.evaluate(
      ([one, two, three]) => window.check.api<unknown>(one, two, three),
      [method, path, body] as const,
    ) as Promise<{ status: number; data: T }>;
  public start = () =>
    this.page.evaluate((stun) => window.check.start(stun), STUN_SERVERS);
  public log = () =>
    this.page.evaluate(() => window.check.log) as Promise<Entry[]>;
  public send = (command: ChatCommandDto) =>
    this.page.evaluate((sent) => window.check.send(sent), command);

  public events = async (): Promise<ChatEventDto[]> =>
    (await this.log()).flatMap((entry) =>
      entry.type === 'event' ? [entry.data] : [],
    );
  public states = async (): Promise<LinkState[]> =>
    (await this.log()).flatMap((entry) =>
      entry.type === 'state' ? [entry.data] : [],
    );

  public online = () =>
    until('связь открыта', async () => {
      const last = (await this.states()).at(-1);
      return last?.status === 'online';
    });
  public offline = async () => {
    const state = await until(
      'связи нет, причина известна',
      async () => {
        const last = (await this.states()).at(-1);
        return last?.status === 'offline' && last;
      },
      70_000,
    );
    return state.failure;
  };

  /** Resolves with the time it took, once the machine has answered. */
  public ask = async (command: ChatCommandDto, timeoutMs?: number) => {
    const startedAt = performance.now();
    await this.send(command);
    const answer = await until(
      `ответ на ${command.command}`,
      async () =>
        (await this.events()).find(
          ({ data }) => 'commandId' in data && data.commandId === command.id,
        ),
      timeoutMs,
    );
    return { answer, ms: Math.round(performance.now() - startedAt) };
  };
}

export type Stage = {
  directory: string;
  phone: Device;
  /** With the password, on the phone. */
  signIn: () => Promise<void>;
  browser: Browser;
  openDevice: () => Promise<Device>;
  spawnIn: (namespace: string, command: string[]) => ChildProcess;
  startDaemon: () => Promise<void>;
  killDaemon: () => Promise<void>;
  /** The way systemd does. Resolves with the time it took. */
  stopDaemon: () => Promise<number>;
  daemonLog: () => string;
  startSite: (...options: string[]) => Promise<void>;
  stopSite: () => Promise<void>;
  siteLog: () => string;
  murr: (...args: string[]) => string;
  createChat: (device?: Device) => Promise<string>;
  /** Everything there is in the chat, over the same link. */
  textsOf: (chatId: string, device?: Device) => Promise<string[]>;
};

export const message = (chatId: string, text: string): ChatCommandDto => ({
  id: randomUUID(),
  command: 'send-message',
  data: { chatId, message: { id: randomUUID(), text } },
});

const kill = async (child: ChildProcess | undefined) => {
  if (!child || child.exitCode !== null || child.signalCode) return;
  const isStopped = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGKILL');
  await isStopped;
};

export const withStage = async (
  options: {
    intercept: boolean;
    udpPort: number | null;
    wifi: boolean;
    vpn: boolean;
    /** STUN servers have names, and DNS servers of the machine are silent. */
    silentDns: 'all' | 'first' | null;
    slowStun: boolean;
  },
  play: (stage: Stage) => Promise<void>,
): Promise<void> => {
  const directory = await mkdtemp(join(homedir(), '.murr-link-'));
  const children: ChildProcess[] = [];
  const logs = { daemon: '', site: '' };
  const spawnIn = (
    namespace: string,
    command: string[],
    env: NodeJS.ProcessEnv = process.env,
  ) => {
    const child = spawn('ip', ['netns', 'exec', namespace, ...command], {
      env,
    });
    children.push(child);
    return child;
  };

  const home = join(directory, 'home');
  const bin = join(directory, 'bin');
  await Promise.all([home, bin].map((path) => mkdir(path)));
  await symlink(process.execPath, join(bin, 'node'));
  const daemonEnv = {
    HOME: home,
    MURR_HOME: join(home, '.murr'),
    XDG_DATA_HOME: join(home, 'data'),
    XDG_CONFIG_HOME: join(home, 'config'),
    PATH: `${bin}:/usr/bin:/bin:/usr/sbin:/sbin`,
    MURR_STUN_SERVERS: options.silentDns
      ? 'one.stun.test:3478,two.stun.test:3478'
      : STUN_SERVERS.join(','),
  };
  const murr = (...args: string[]) =>
    execFileSync(
      'ip',
      ['netns', 'exec', 'machine', process.execPath, DAEMON, ...args],
      { env: daemonEnv, encoding: 'utf8' },
    );

  let site: ChildProcess | undefined;
  const startSite = async (...extra: string[]) => {
    site = spawnIn('internet', [
      process.execPath,
      join(import.meta.dirname, 'internet.ts'),
      '--role=site',
      `--socket=${process.env.CHECK_SERVER}`,
      `--page=${process.env.CHECK_PAGE}`,
      ...extra,
    ]);
    site.stderr!.on('data', (data) => (logs.site += data));
    await until('сайт отвечает', () => {
      try {
        return run(
          `ip netns exec internet curl -s -o /dev/null -w ok ${SITE}/api/health`,
        );
      } catch {
        return false;
      }
    });
  };

  let daemon: ChildProcess | undefined;
  const startDaemon = async () => {
    const before = logs.daemon.length;
    daemon = spawnIn('machine', [process.execPath, DAEMON, 'start'], daemonEnv);
    for (const stream of [daemon.stdout!, daemon.stderr!])
      stream.on('data', (data) => (logs.daemon += data));
    await until('daemon в сети', () =>
      /online|connected/i.test(logs.daemon.slice(before)),
    );
  };

  const launcher = join(directory, 'browser');
  await writeFile(
    launcher,
    `#!/bin/sh\nexec ip netns exec phone ${chromium.executablePath()} "$@"\n`,
  );
  await chmod(launcher, 0o755);

  let browser: Browser | undefined;
  let first: Device | undefined;
  try {
    spawnIn('internet', [
      process.execPath,
      join(import.meta.dirname, 'internet.ts'),
      '--role=stun',
      ...(options.slowStun ? ['--slow'] : []),
    ]);
    if (options.silentDns) {
      const file = join(directory, 'resolv.conf');
      const servers =
        options.silentDns === 'first'
          ? ['198.51.100.1', '203.0.113.1']
          : ['198.51.100.1'];
      await writeFile(
        file,
        servers.map((server) => `nameserver ${server}\n`).join(''),
      );
      // Only in the namespace of this scenario.
      run(`mount --bind ${file} /etc/resolv.conf`);
    }
    if (options.vpn) turnVpnOn();
    if (!options.wifi) run('ip -n phone link set wlan0 down');
    await startSite(...(options.intercept ? ['--intercept'] : []));
    const launched = await chromium.launch({
      executablePath: launcher,
      args: [
        `--unsafely-treat-insecure-origin-as-secure=${SITE},${OTHER_SITE}`,
      ],
    });
    browser = launched;
    const context = await launched.newContext();
    const openPage = async () => {
      const page = await context.newPage();
      await page.goto(SITE);
      await page.waitForFunction(() => 'check' in window);
      return new Device(page);
    };
    const phone = await openPage();
    first = phone;
    const credentials = {
      email: `${randomUUID()}@murr.test`,
      password: 'correct horse',
    };
    await phone.api('POST', '/auth/sign-up', credentials);
    const { data } = await phone.api<{ code: string }>(
      'POST',
      '/machines/pairing-codes',
    );
    murr('pair', data.code, '--server', SITE, '--name', 'check');
    if (options.udpPort) murr('udp-port', String(options.udpPort));
    await startDaemon();

    const createChat = async (device = phone) => {
      const runtimeId = await until('runtime машины', async () => {
        const list = await device.api<{ runtimes: { id: string }[] }[]>(
          'GET',
          '/machines',
        );
        return list.data[0]?.runtimes[0]?.id;
      });
      const agent = await device.api<{ id: string }>('POST', '/agents', {
        name: `agent${Date.now()}`,
        description: 'check',
        instructions: '',
        avatar: {
          kind: 'generated',
          shape: 'cercle',
          expression: 'fier',
          color: 'bleu',
        },
        runtimeId,
      });
      if (agent.status >= 400) throw new Error(JSON.stringify(agent));
      const chatId = randomUUID();
      await until('чат создан', async () => {
        const { answer } = await device.ask({
          id: randomUUID(),
          command: 'create-chat',
          data: {
            chatId,
            agentId: agent.data.id,
            message: { id: randomUUID(), text: 'первое' },
          },
        });
        return answer.event === 'command-accepted';
      });
      return chatId;
    };
    const textsOf = async (chatId: string, device = phone) => {
      const texts: string[] = [];
      let beforePosition: number | null = null;
      for (;;) {
        const { answer } = await device.ask({
          id: randomUUID(),
          command: 'load-items',
          data: { chatId, beforePosition },
        });
        if (answer.event !== 'items-loaded')
          throw new Error(JSON.stringify(answer));
        const { items, hasMore } = answer.data;
        texts.unshift(
          ...items.flatMap((item) =>
            item.kind === 'message' && item.author === 'account'
              ? [item.text]
              : [],
          ),
        );
        if (!hasMore) return texts;
        beforePosition = items[0]!.position;
      }
    };

    await play({
      directory,
      phone,
      signIn: async () => {
        await phone.api('POST', '/auth/sign-in', credentials);
      },
      browser: launched,
      openDevice: openPage,
      spawnIn,
      startDaemon,
      killDaemon: () => kill(daemon),
      stopDaemon: async () => {
        const startedAt = performance.now();
        run('ip netns exec machine pkill -TERM -f "[m]urr.*start"');
        await until('daemon завершился', () => daemon!.exitCode !== null);
        return Math.round(performance.now() - startedAt);
      },
      daemonLog: () => logs.daemon,
      startSite,
      stopSite: () => kill(site),
      siteLog: () => logs.site,
      murr,
      createChat,
      textsOf,
    });
  } catch (error) {
    const entries = (await first?.log().catch(() => [])) ?? [];
    const states = entries.map(
      ({ at, type, data }) =>
        `${at % 1_000_000} ${type} ${JSON.stringify(data).slice(0, 160)}`,
    );
    throw new Error(
      `${error}\n--- daemon\n${logs.daemon}\n--- phone\n${states.slice(-40).join('\n')}\n--- site\n${logs.site}`,
      {
        cause: error,
      },
    );
  } finally {
    await browser?.close().catch(() => undefined);
    await Promise.all(children.map(kill));
    await rm(directory, { recursive: true, force: true });
  }
};
