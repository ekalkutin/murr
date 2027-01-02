import { setTimeout as sleep } from 'node:timers/promises';

import {
  Device,
  message,
  nft,
  OTHER_SITE,
  run,
  SITE,
  turnVpnOn,
  until,
  type Stage,
} from './stage.ts';

type Scenario = {
  carrier?: 'symmetric';
  /** A server with a public address and what its firewall does with UDP. */
  firewall?: 'incoming' | 'port' | 'all';
  wifi?: boolean;
  /** The machine goes out through an exit node from the start. */
  vpn?: boolean;
  intercept?: boolean;
  udpPort?: number;
  play: (stage: Stage) => Promise<unknown>;
};

const expect = (isTrue: unknown, what: string, details?: unknown) => {
  if (!isTrue) throw new Error(`${what}: ${JSON.stringify(details)}`);
};
const expectSame = (actual: unknown, expected: unknown, what: string) =>
  expect(JSON.stringify(actual) === JSON.stringify(expected), what, {
    actual,
    expected,
  });

const connect = async ({ phone }: Stage) => {
  const startedAt = performance.now();
  await phone.start();
  await phone.online();
  return Math.round(performance.now() - startedAt);
};
/** Gives up the Wi-Fi the way a phone does when it leaves home. */
const wifi = (state: 'up' | 'down') => {
  run(`ip -n phone link set wlan0 ${state}`);
  if (state === 'up')
    run('ip -n phone route add default via 192.168.50.1 metric 100');
};
const loseUdp = () =>
  nft('home', "insert rule ip check forward meta l4proto udp drop comment 'x'");
const passUdp = () =>
  run(
    `ip netns exec home sh -c '${process.env.NFT ?? 'nft'} -a list chain ip check forward' | sed -n 's/.*udp drop.*handle //p'`,
  )
    .trim()
    .split('\n')
    .forEach((handle) =>
      nft('home', `delete rule ip check forward handle ${handle}`),
    );

/** Goes online again only after it has been something else. */
const reconnected = async (phone: Device, since: number) =>
  until(
    'подключение после обрыва',
    async () => {
      const states = (await phone.log()).filter(
        ({ type, at }) => type === 'state' && at > since,
      );
      const last = states.at(-1);
      return last?.type === 'state' && last.data.status === 'online' && last;
    },
    60_000,
  ).then(({ at }) => at - since);

const expectDirectPath = async (stage: Stage, path: string) => {
  const ms = await connect(stage);
  await until('путь в журнале', () => stage.daemonLog().includes(path));
  const chatId = await stage.createChat();
  const { ms: answerMs } = await stage.phone.ask(message(chatId, 'второе'));
  expectSame(
    await stage.textsOf(chatId),
    ['первое', 'второе'],
    'Сообщения в чате',
  );
  return `подключение ${ms} мс, ответ ${answerMs} мс`;
};

const expectNoPath = async (
  stage: Stage,
  reason: string,
  machineUdpPort: number | null = null,
) => {
  await stage.phone.start();
  expectSame(
    await stage.phone.offline(),
    { problem: 'no-direct-path', reason, machineUdpPort },
    'Причина',
  );
};

export const scenarios: Record<string, Scenario> = {
  'домашний NAT и обычный оператор': {
    play: (stage) => expectDirectPath(stage, 'over the internet'),
  },
  'одна сеть Wi-Fi': {
    wifi: true,
    play: (stage) => expectDirectPath(stage, 'over the local network'),
  },
  'машина за выходным узлом VPN': {
    vpn: true,
    play: (stage) => expectDirectPath(stage, 'over the internet'),
  },
  'на машине включили VPN': {
    play: async (stage) => {
      await connect(stage);
      const chatId = await stage.createChat();
      const since = Date.now();
      turnVpnOn();
      await stage.phone.ask(message(chatId, 'через VPN'), 60_000);
      expectSame(
        await stage.textsOf(chatId),
        ['первое', 'через VPN'],
        'Без повторов',
      );
      return `ответ через ${Date.now() - since} мс`;
    },
  },
  'симметричный NAT оператора': {
    carrier: 'symmetric',
    play: (stage) => expectNoPath(stage, 'device-nat-strict'),
  },

  'сервер: входящий UDP закрыт': {
    firewall: 'incoming',
    play: (stage) => expectDirectPath(stage, 'over the internet'),
  },
  'сервер: входящий UDP закрыт, строгий NAT у телефона': {
    firewall: 'incoming',
    carrier: 'symmetric',
    play: (stage) => expectNoPath(stage, 'machine-firewall'),
  },
  'сервер: порт открыт, строгий NAT у телефона, два устройства': {
    firewall: 'port',
    carrier: 'symmetric',
    udpPort: 41_000,
    play: async (stage) => {
      const result = await expectDirectPath(stage, 'over the internet');
      const second = await stage.openDevice();
      await second.start();
      await second.online();
      const chatId = await stage.createChat(second);
      await Promise.all([
        stage.phone.ask(message(chatId, 'с первого')),
        second.ask(message(chatId, 'со второго')),
      ]);
      expect(
        (await stage.textsOf(chatId)).length === 3,
        'Сообщения обоих устройств',
      );
      const sockets = run('ip netns exec machine ss -Hunap');
      expect(sockets.includes(':41000'), 'Порт должен быть один', sockets);
      return result;
    },
  },
  'сервер: UDP закрыт в обе стороны': {
    firewall: 'all',
    udpPort: 41_000,
    play: (stage) => expectNoPath(stage, 'machine-firewall', 41_000),
  },

  'потери 20 %': {
    play: async (stage) => {
      for (const [namespace, device] of [
        ['machine', 'eth0'],
        ['phone', 'cell0'],
      ])
        run(
          `ip netns exec ${namespace} tc qdisc add dev ${device} root netem loss 20% delay 30ms`,
        );
      const ms = await connect(stage);
      const chatId = await stage.createChat();
      const texts = Array.from(
        { length: 60 },
        (_, index) =>
          `${index} ${'текст '.repeat(index === 30 ? 15_000 : 300)}`,
      );
      for (const text of texts) await stage.phone.send(message(chatId, text));
      // The last answer comes after all the others.
      await stage.phone.ask(message(chatId, 'конец'), 120_000);
      expectSame(
        (await stage.textsOf(chatId)).map((text) => text.trim()),
        ['первое', ...texts, 'конец'].map((text) => text.trim()),
        'Каждое сообщение один раз и по порядку',
      );
      const states = await stage.phone.states();
      return `подключение ${ms} мс, состояний ${states.length}`;
    },
  },

  'канал замолчал': {
    play: async (stage) => {
      await connect(stage);
      const chatId = await stage.createChat();
      const since = Date.now();
      loseUdp();
      const lost = message(chatId, 'в тишину');
      await stage.phone.send(lost);
      await until('тишина замечена', async () =>
        (await stage.phone.states()).some(
          ({ status }) => status === 'reconnecting' || status === 'offline',
        ),
      );
      const noticed = Date.now() - since;
      passUdp();
      const ms = await reconnected(stage.phone, since);
      await until('ответ после повтора', async () =>
        (await stage.phone.events()).some(
          ({ data }) => 'commandId' in data && data.commandId === lost.id,
        ),
      );
      expectSame(
        await stage.textsOf(chatId),
        ['первое', 'в тишину'],
        'Без повторов',
      );
      return `тишина замечена через ${noticed} мс, снова в сети через ${ms} мс`;
    },
  },

  'kill -9 daemon': {
    play: async (stage) => {
      await connect(stage);
      const chatId = await stage.createChat();
      const since = Date.now();
      await stage.killDaemon();
      const lost = message(chatId, 'пока daemon лежит');
      await stage.phone.send(lost);
      await sleep(2000);
      await stage.startDaemon();
      const ms = await reconnected(stage.phone, since);
      await until('ответ после повтора', async () =>
        (await stage.phone.events()).some(
          ({ data }) => 'commandId' in data && data.commandId === lost.id,
        ),
      );
      expectSame(
        await stage.textsOf(chatId),
        ['первое', 'пока daemon лежит'],
        'Без повторов',
      );
      return `снова в сети через ${ms} мс`;
    },
  },

  'daemon остановили и запустили': {
    play: async (stage) => {
      await connect(stage);
      const since = Date.now();
      const noticing = until(
        'обрыв замечен',
        async () => (await stage.phone.states()).at(-1)?.status !== 'online',
      ).then(() => Date.now() - since);
      const stopMs = await stage.stopDaemon();
      const noticedMs = await noticing;
      expect(stopMs < 3000 && noticedMs < 1000, 'Остановка без задержки', {
        stopMs,
        noticedMs,
      });
      await stage.startDaemon();
      await reconnected(stage.phone, since);
      return `остановка ${stopMs} мс, обрыв замечен через ${noticedMs} мс`;
    },
  },

  'сервер остановлен во время чата': {
    play: async (stage) => {
      await connect(stage);
      const chatId = await stage.createChat();
      const before = (await stage.phone.states()).length;
      await stage.stopSite();
      for (let index = 0; index < 6; index++) {
        await sleep(5000);
        await stage.phone.ask(message(chatId, `без сервера ${index}`));
      }
      expect(
        (await stage.phone.states()).length === before,
        'Канал не должен рваться',
        await stage.phone.states(),
      );
      // A daemon without the server still knows its devices, but nobody
      // passes on an offer.
      const since = Date.now();
      loseUdp();
      await until('причина', async () => {
        const last = (await stage.phone.states()).at(-1);
        return (
          last?.status === 'offline' &&
          last.failure.problem === 'server-unreachable'
        );
      });
      passUdp();
      await stage.startSite();
      await reconnected(stage.phone, since);
    },
  },

  'перезагрузка страницы': {
    play: async (stage) => {
      await connect(stage);
      const chatId = await stage.createChat();
      for (let count = 0; count < 10; count++) {
        await stage.phone.page.reload();
        await stage.phone.page.waitForFunction(() => 'check' in window);
        await connect(stage);
      }
      expectSame(await stage.textsOf(chatId), ['первое'], 'История');
      const devices = new Set(
        stage.daemonLog().match(/Device \S+ is connected/g),
      );
      expect(devices.size === 1, 'Устройство то же', [...devices]);
    },
  },

  'телефон ушёл из Wi-Fi и вернулся': {
    wifi: true,
    play: async (stage) => {
      await connect(stage);
      const chatId = await stage.createChat();
      const times: number[] = [];
      for (const state of ['down', 'up'] as const) {
        const since = Date.now();
        wifi(state);
        const own = message(chatId, state);
        await stage.phone.ask(own, 60_000);
        times.push(Date.now() - since);
      }
      expectSame(
        await stage.textsOf(chatId),
        ['первое', 'down', 'up'],
        'Без повторов',
      );
      return `ответ через ${times.join(' и ')} мс`;
    },
  },

  'телефон уснул на 40 с': {
    play: async (stage) => {
      await connect(stage);
      const chatId = await stage.createChat();
      run("pkill -STOP -f '[m]s-playwright'");
      await sleep(40_000);
      run("pkill -CONT -f '[m]s-playwright'");
      const { ms } = await stage.phone.ask(message(chatId, 'проснулся'));
      expectSame(
        await stage.textsOf(chatId),
        ['первое', 'проснулся'],
        'Без повторов',
      );
      return `ответ через ${ms} мс после пробуждения`;
    },
  },

  'выход из аккаунта закрывает канал': {
    play: async (stage) => {
      await connect(stage);
      const since = Date.now();
      await stage.phone.page.evaluate(() => window.check.signOut());
      await stage.phone.api('POST', '/auth/sign-out');
      const failure = await stage.phone.offline();
      const ms = Date.now() - since;
      expectSame(failure, { problem: 'device-refused' }, 'Причина');
      await sleep(3000);
      expect(
        stage.daemonLog().match(/is connected/g)?.length === 1,
        'Больше никто не подключился',
      );
      return `канал закрыт через ${ms} мс`;
    },
  },

  'устройство отозвали, пока машина не в сети': {
    play: async (stage) => {
      await connect(stage);
      await stage.killDaemon();
      await stage.phone.page.evaluate(() => window.check.stop());
      await stage.phone.page.evaluate(() => window.check.signOut());
      await stage.startDaemon();
      await until('машина узнала об отзыве', () => {
        const file = run(`cat ${stage.directory}/home/.murr/devices.json`);
        const { publicKeys, revokedDeviceIds } = JSON.parse(file) as Record<
          string,
          string[]
        >;
        return publicKeys!.length === 0 && revokedDeviceIds!.length === 1;
      });
      // Its session is over as well, so only the password lets a new key in.
      await stage.signIn();
      await connect(stage);
    },
  },

  'сервер встал посередине канала': {
    intercept: true,
    play: async (stage) => {
      await stage.phone.start();
      await until('канал перехвачен', () =>
        stage.siteLog().includes('intercepted'),
      );
      const failure = await stage.phone.offline();
      expect(
        ['device-refused', 'machine-not-verified'].includes(failure.problem),
        'Причина',
        failure,
      );
      expectSame(await stage.phone.events(), [], 'Чатов никто не получил');
      expect(
        !stage.daemonLog().includes('is connected'),
        'Машина не приняла устройство',
      );
      return failure.problem;
    },
  },

  'чужая страница и чужой аккаунт': {
    play: async (stage) => {
      await connect(stage);
      const machines = await stage.phone.api<{ id: string }[]>(
        'GET',
        '/machines',
      );
      const path = `/machines/${machines.data[0]!.id}/links`;
      const offer = {
        protocolVersion: 1,
        sessionId: crypto.randomUUID(),
        deviceId: 'x'.repeat(43),
        sdp: 'v=0',
      };
      // Same browser with its session, but a page of another site.
      const page = await stage.phone.page.context().newPage();
      await page.goto(OTHER_SITE);
      const outcome = await page.evaluate(
        async ([url, body]) =>
          fetch(url, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body,
          }).then(
            ({ status }) => `status ${status}`,
            () => 'blocked',
          ),
        [`${SITE}/api${path}`, JSON.stringify(offer)] as const,
      );
      expectSame(outcome, 'blocked', 'Запрос чужой страницы');

      const context = await stage.browser.newContext();
      const stranger = new Device(await context.newPage());
      await stranger.page.goto(SITE);
      await stranger.page.waitForFunction(() => 'check' in window);
      expectSame(
        (await stranger.api('POST', path, offer)).status,
        401,
        'Без входа',
      );
      await stranger.api('POST', '/auth/sign-up', {
        email: `${crypto.randomUUID()}@murr.test`,
        password: 'correct horse',
      });
      expectSame(
        (await stranger.api('POST', path, offer)).status,
        404,
        'Чужая машина',
      );
      await context.close();
    },
  },

  'чужой в домашней сети': {
    wifi: true,
    play: async (stage) => {
      await connect(stage);
      const ports = [
        ...new Set(
          run('ip netns exec machine ss -Hunal')
            .split('\n')
            .flatMap((line) => line.match(/:(\d+)\s+\S+:\*/)?.[1] ?? []),
        ),
      ].filter((port) => port !== '5353');
      expect(ports.length > 0, 'У машины есть порты');
      const probe = stage.spawnIn('home', [
        process.execPath,
        `${import.meta.dirname}/stranger.ts`,
        '192.168.50.2',
        ...ports,
      ]);
      let output = '';
      probe.stdout!.on('data', (data) => (output += data));
      await new Promise((resolve) => probe.once('exit', resolve));
      expectSame(output.trim(), 'answers: 0', 'Ответы чужому');
      await stage.createChat();
      return `портов ${ports.length}`;
    },
  },
};
