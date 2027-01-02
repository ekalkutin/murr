/* oxlint-disable no-console */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { chromium, type Page } from 'playwright-core';

const { values } = parseArgs({
  options: {
    only: { type: 'string', default: '' },
    screenshots: { type: 'string' },
    // Set by the script itself for a process inside the namespaces.
    scenario: { type: 'string' },
    stun: { type: 'boolean', default: false },
  },
});

const STUN_SERVERS = ['198.51.100.1:3478', '203.0.113.1:3478'];
const PORT = '8790';

/** Answers with the address it sees, one socket for every address of the host. */
const serveStun = () => {
  for (const server of STUN_SERVERS) {
    const [host, port] = server.split(':');
    const socket = createSocket('udp4');
    socket.on('message', (request, { address, port: from }) => {
      if (request.length < 20 || request.readUInt16BE(0) !== 1) return;
      const reply = Buffer.alloc(32);
      reply.writeUInt16BE(0x0101, 0);
      reply.writeUInt16BE(12, 2);
      request.copy(reply, 4, 4, 20);
      reply.writeUInt16BE(0x0020, 20);
      reply.writeUInt16BE(8, 22);
      reply[25] = 1;
      reply.writeUInt16BE(from ^ 0x2112, 26);
      const own = address.split('.').map(Number);
      [0x21, 0x12, 0xa4, 0x42].forEach(
        (byte, index) => (reply[28 + index] = own[index]! ^ byte),
      );
      socket.send(reply, from, address);
    });
    socket.bind(Number(port), host);
  }
};

const inside = (namespace: string, command: string[]) =>
  ['ip', 'netns', 'exec', namespace, ...command] as const;

const run = (command: string) => execFileSync('sh', ['-c', command]);
const turnWifi = (state: 'up' | 'down') => {
  run(`ip -n phone link set wlan0 ${state}`);
  if (state === 'up')
    run('ip -n phone route add default via 192.168.50.1 metric 100');
};
/** Routes like those of a VPN that takes all the traffic except the home network. */
const turnVpn = (state: 'on' | 'off') =>
  run(
    `for half in 0.0.0.0/1 128.0.0.0/1; do ip -n machine route ${state === 'on' ? 'add' : 'del'} $half via 10.8.0.1 dev eth9; done`,
  );
/** The machine keeps its address in VPN, only the external one changes. */
const switchExitNode = () =>
  run(
    'ip -n vpn address add 192.0.2.3/24 dev wan; ip -n vpn address del 192.0.2.2/24 dev wan; ip -n vpn address add 192.0.2.3/24 dev wan 2>/dev/null; ip -n vpn route replace default via 192.0.2.1',
  );

const children: ChildProcess[] = [];
const spawnInside = (namespace: string, command: string[]) => {
  const [file, ...args] = inside(namespace, command);
  const child = spawn(file, args);
  children.push(child);
  return child;
};

const startProbe = (out: string) => {
  const main = join(import.meta.dirname, '../src/main.ts');
  const child = spawnInside('machine', [
    process.execPath,
    main,
    '--port',
    PORT,
    '--out',
    out,
    ...STUN_SERVERS.flatMap((server) => ['--stun', server]),
  ]);
  let output = '';
  return new Promise<{ child: ChildProcess; local: string; phone: string }>(
    (resolve, reject) => {
      child.once('exit', () => reject(new Error(output)));
      child.stderr.on('data', (data) => (output += data));
      child.stdout.on('data', (data) => {
        output += data;
        const local = output.match(/http:\/\/localhost\S+/)?.[0];
        const phone = output.match(/На телефоне:\s+(\S+)/)?.[1];
        if (output.includes('Остановить') && local && phone)
          resolve({ child, local, phone });
      });
    },
  );
};

const stopProbe = async (child: ChildProcess) => {
  const isStopped = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGKILL');
  await isStopped;
};

type Stage = {
  phone: Page;
  computer: Page;
  probe: Awaited<ReturnType<typeof startProbe>>;
  restartProbe: () => Promise<unknown>;
  shoot: (page: Page, name: string) => Promise<void>;
};

const launchIn = async (namespace: string, directory: string) => {
  const launcher = join(directory, `browser-${namespace}`);
  const command = inside(namespace, [chromium.executablePath()]).join(' ');
  await writeFile(launcher, `#!/bin/sh\nexec ${command} "$@"\n`);
  await chmod(launcher, 0o755);
  return chromium.launch({ executablePath: launcher });
};

const prepare = async ({ phone }: Stage) => {
  await phone.click('#mobile');
  await phone.locator('#switched').waitFor();
};

const readCode = async (phone: Page) => {
  await phone.locator('#entered').waitFor({ timeout: 15_000 });
  return (await phone.textContent('#code'))!;
};

const leaveWifi = async (stage: Stage) => {
  await prepare(stage);
  turnWifi('down');
  await stage.phone.click('#switched');
  return readCode(stage.phone);
};

const enterCode = async ({ computer }: Stage, code: string) => {
  await computer.fill('#code-input', code);
  await computer.click('#code-form button');
  await computer.getByText('Код принят').waitFor();
};

const expectText = async (page: Page, ...texts: string[]) => {
  const card = page.locator('#results section').first();
  for (const text of texts)
    await card
      .getByText(text)
      .first()
      .waitFor({ state: 'attached', timeout: 60_000 })
      .catch(async () => {
        const content = await page.locator('#results').textContent();
        throw new Error(`Нет текста «${text}» в:\n${content}`);
      });
};

const NO_CONCLUSION = 'О TURN это ничего не говорит';
const VPN_SETUP = 'домашняя сеть без VPN не проверена';

/** The attempt may connect or not, either way it describes no single setup. */
const failAfterRouteChange = async (stage: Stage, code: string) => {
  await sleep(1500);
  await enterCode(stage, code);
  await sleep(1000);
  await stage.phone.click('#entered', { timeout: 3000 }).catch(() => undefined);
  await stage.phone.locator('#results section').waitFor({ timeout: 60_000 });
  turnWifi('up');
  await expectText(stage.phone, 'сменился выход в интернет', NO_CONCLUSION);
};

type Scenario = {
  carrier?: 'symmetric' | 'open';
  isVpnOn?: boolean;
  play: (stage: Stage) => Promise<void>;
};

const scenarios: Record<string, Scenario> = {
  'прямая связь через два NAT': {
    play: async (stage) => {
      const code = await leaveWifi(stage);
      await stage.shoot(stage.phone, 'mobile-code');
      const typo = (code[0] === '0' ? '1' : '0') + code.slice(1);
      await stage.computer.fill('#code-input', typo);
      await stage.computer.click('#code-form button');
      await stage.computer.getByText('Код не подошёл').waitFor();
      await enterCode(stage, code.toLowerCase().replaceAll('-', ' '));
      await stage.shoot(stage.computer, 'computer-countdown');
      await stage.phone.click('#entered');
      await expectText(
        stage.phone,
        'Прямая связь есть',
        'прямая связь открылась без TURN',
        'Кнопку нажали через',
        'напрямую, через интернет',
        'Скорость',
      );
      await stage.shoot(stage.phone, 'mobile-direct');
    },
  },

  'канал открылся до кнопки': {
    carrier: 'open',
    play: async (stage) => {
      await enterCode(stage, await leaveWifi(stage));
      await expectText(
        stage.phone,
        'Прямая связь есть',
        'от ввода кода',
        'Канал открылся до кнопки',
      );
      const content = await stage.phone.textContent('#results');
      if (content!.includes('Кнопку нажали'))
        throw new Error(`Нажатие, которого не было:\n${content}`);
      await stage.shoot(stage.phone, 'mobile-opened-early');
    },
  },

  'симметричный NAT оператора': {
    carrier: 'symmetric',
    play: async (stage) => {
      await enterCode(stage, await leaveWifi(stage));
      await stage.phone.click('#entered');
      await expectText(stage.phone, 'Вывода пока нет', 'симметричного NAT');
      await stage.shoot(stage.phone, 'mobile-no-answer-yet');
      turnWifi('up');
      await expectText(stage.phone, 'Прямого пути по IPv4 нет', 'IPv6 не');
      await stage.shoot(stage.phone, 'mobile-no-path');
    },
  },

  'код не введён, вторая попытка удалась': {
    play: async (stage) => {
      await leaveWifi(stage);
      await stage.phone.click('#entered');
      await expectText(stage.phone, 'Вывода пока нет', 'вовремя ли ввели код');
      await stage.phone.click('#mobile');
      await enterCode(stage, await readCode(stage.phone));
      await stage.phone.click('#entered');
      await expectText(stage.phone, 'Прямая связь есть');
      turnWifi('up');
      const first = stage.phone.locator('#results section').nth(1);
      await first.getByText('Код не ввели').waitFor({ timeout: 30_000 });
      await first.getByText(NO_CONCLUSION).waitFor();
      await stage.shoot(stage.phone, 'mobile-code-missing');
    },
  },

  'кнопка через 43 с после кода': {
    play: async (stage) => {
      await enterCode(stage, await leaveWifi(stage));
      await sleep(26_000);
      await stage.computer.getByText('Время вышло').waitFor();
      await sleep(17_000);
      await stage.phone.click('#entered');
      await expectText(stage.phone, 'Вывода пока нет');
      turnWifi('up');
      await expectText(stage.phone, 'разошлись по времени', NO_CONCLUSION);
    },
  },

  'код через 20 с после кнопки': {
    play: async (stage) => {
      const code = await leaveWifi(stage);
      await stage.phone.click('#entered');
      await sleep(20_000);
      await enterCode(stage, code);
      await expectText(stage.phone, 'Вывода пока нет');
      turnWifi('up');
      await expectText(stage.phone, 'разошлись по времени', NO_CONCLUSION);
    },
  },

  'машина не знает внешнего адреса': {
    play: async (stage) => {
      run(
        `ip netns exec home ${process.env.NFT ?? 'nft'} insert rule ip probe forward udp dport 3478 drop`,
      );
      // The answers of the start are considered fresh for a few seconds.
      await sleep(6000);
      await stage.phone.click('#mobile');
      await expectText(
        stage.phone,
        'Машина не узнала свой внешний адрес',
        NO_CONCLUSION,
        'мобильный интернет',
      );
    },
  },

  'Wi-Fi включён, HTTP не отвечает': {
    play: async (stage) => {
      await prepare(stage);
      await stage.phone.route('**/api/**', (route) => route.abort());
      await stage.phone.click('#switched');
      await expectText(stage.phone, 'всё ещё в домашнем Wi-Fi', NO_CONCLUSION);
    },
  },

  'Wi-Fi вернулся до соединения': {
    play: async (stage) => {
      const code = await leaveWifi(stage);
      turnWifi('up');
      await stage.phone.route('**/api/**', (route) => route.abort());
      await enterCode(stage, code);
      // The machine may reach the phone before this step.
      await stage.phone
        .click('#entered', { timeout: 3000 })
        .catch(() => undefined);
      await expectText(stage.phone, 'по локальной сети', NO_CONCLUSION);
      await stage.shoot(stage.phone, 'mobile-over-wifi');
    },
  },

  'пробу перезапустили': {
    play: async (stage) => {
      await prepare(stage);
      await stage.restartProbe();
      await stage.phone.click('#switched');
      await expectText(stage.phone, 'пробу перезапустили', NO_CONCLUSION);
      if (await stage.phone.locator('#code-step').isVisible())
        throw new Error('Ответ 403 принят за смену сети');
    },
  },

  'результат после перезапуска не задерживает остальные': {
    play: async (stage) => {
      await leaveWifi(stage);
      await stage.phone.click('#entered');
      await expectText(stage.phone, 'Вывода пока нет', 'ещё не попал');
      await stage.restartProbe();
      turnWifi('up');
      await expectText(stage.phone, 'Машина не приняла результат');
    },
  },

  'проба остановлена, телефон в Wi-Fi': {
    play: async (stage) => {
      await prepare(stage);
      await stopProbe(stage.probe.child);
      await stage.phone.click('#switched');
      await expectText(stage.phone, 'всё ещё в домашнем Wi-Fi', NO_CONCLUSION);
    },
  },

  'VPN на машине: прямая связь': {
    isVpnOn: true,
    play: async (stage) => {
      if (!stage.probe.phone.startsWith('http://192.168.50.2:'))
        throw new Error(`Ссылка не на домашний адрес: ${stage.probe.phone}`);
      await stage.computer.getByText('выходит в интернет через VPN').waitFor();
      await enterCode(stage, await leaveWifi(stage));
      await stage.phone.click('#entered');
      await expectText(
        stage.phone,
        'Прямая связь есть',
        VPN_SETUP,
        'напрямую, через интернет',
      );
      await stage.shoot(stage.phone, 'mobile-vpn-direct');
    },
  },

  'VPN на машине: симметричный NAT оператора': {
    isVpnOn: true,
    carrier: 'symmetric',
    play: async (stage) => {
      await enterCode(stage, await leaveWifi(stage));
      await stage.phone.click('#entered');
      await expectText(stage.phone, 'Вывода пока нет');
      turnWifi('up');
      await expectText(stage.phone, 'Прямого пути по IPv4 нет', VPN_SETUP);
      await stage.shoot(stage.phone, 'mobile-vpn-no-path');
    },
  },

  'VPN на машине: Wi-Fi включён, HTTP не отвечает': {
    isVpnOn: true,
    play: async (stage) => {
      await prepare(stage);
      await stage.phone.route('**/api/**', (route) => route.abort());
      await stage.phone.click('#switched');
      await expectText(stage.phone, 'всё ещё в домашнем Wi-Fi', NO_CONCLUSION);
    },
  },

  'VPN включили во время попытки': {
    play: async (stage) => {
      const code = await leaveWifi(stage);
      turnVpn('on');
      await failAfterRouteChange(stage, code);
    },
  },

  'VPN выключили во время попытки': {
    isVpnOn: true,
    play: async (stage) => {
      const code = await leaveWifi(stage);
      turnVpn('off');
      await failAfterRouteChange(stage, code);
    },
  },

  'выходной узел переключили во время попытки': {
    isVpnOn: true,
    play: async (stage) => {
      const code = await leaveWifi(stage);
      switchExitNode();
      await failAfterRouteChange(stage, code);
    },
  },

  'экран погас после кода': {
    play: async (stage) => {
      await leaveWifi(stage);
      await stage.phone.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await expectText(stage.phone, 'Экран погас', NO_CONCLUSION);
    },
  },
};

const playInside = async (name: string) => {
  const directory = await mkdtemp(join(homedir(), '.murr-nat-'));
  const stun = spawnInside('internet', [
    process.execPath,
    import.meta.filename,
    '--stun',
  ]);
  stun.stderr?.pipe(process.stderr);
  if (scenarios[name]!.isVpnOn) turnVpn('on');
  const browsers = await Promise.all([
    launchIn('phone', directory),
    launchIn('machine', directory),
  ]);
  try {
    const probe = await startProbe(directory);
    const [phone, computer] = await Promise.all([
      browsers[0].newPage({ viewport: { width: 375, height: 740 } }),
      browsers[1].newPage({ viewport: { width: 1100, height: 900 } }),
    ]);
    await Promise.all([phone.goto(probe.phone), computer.goto(probe.local)]);
    await scenarios[name]!.play({
      phone,
      computer,
      probe,
      restartProbe: async () => {
        await stopProbe(probe.child);
        await startProbe(directory);
      },
      shoot: async (page, file) => {
        if (!values.screenshots) return;
        await mkdir(values.screenshots, { recursive: true });
        const path = join(values.screenshots, `${file}.png`);
        await page.screenshot({ path, fullPage: true });
      },
    });
    const overflow = await phone.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    if (overflow > 0) throw new Error(`Страница шире экрана на ${overflow}px`);
  } finally {
    await Promise.all(browsers.map((browser) => browser.close()));
    for (const child of children) child.kill('SIGKILL');
    await rm(directory, { recursive: true, force: true });
  }
};

const playAll = () =>
  Promise.all(
    Object.entries(scenarios)
      .filter(([name]) => name.includes(values.only))
      .map(async ([name, { carrier = 'plain' }]) => {
        const child = spawn('unshare', [
          '--user',
          '--map-root-user',
          '--net',
          '--mount',
          '--pid',
          '--fork',
          '--kill-child',
          '--mount-proc',
          'bash',
          join(import.meta.dirname, 'nat.sh'),
          carrier,
          process.execPath,
          import.meta.filename,
          '--scenario',
          name,
          ...(values.screenshots ? ['--screenshots', values.screenshots] : []),
        ]);
        let output = '';
        child.stdout.on('data', (data) => (output += data));
        child.stderr.on('data', (data) => (output += data));
        const code = await new Promise((resolve) => child.on('exit', resolve));
        console.log(code === 0 ? `OK   ${name}` : `FAIL ${name}\n${output}`);
        if (code !== 0) process.exitCode = 1;
      }),
  );

if (values.stun) serveStun();
else if (values.scenario) {
  await playInside(values.scenario).catch((error: Error) => {
    console.log(error.message);
    process.exitCode = 1;
  });
  process.exit();
} else await playAll();
