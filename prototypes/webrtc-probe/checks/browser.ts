/* oxlint-disable no-console */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { chromium, firefox, type Page } from 'playwright-core';

const { values } = parseArgs({
  options: {
    browser: { type: 'string', default: 'chromium' },
    // Runs the scenarios whose names contain this text.
    only: { type: 'string', default: '' },
    screenshots: { type: 'string' },
  },
});

const engine = { chromium, firefox }[values.browser];
if (!engine) throw new Error(`Unknown browser ${values.browser}`);

// `/tmp` is often in memory.
const temp = await mkdtemp(join(homedir(), '.murr-probe-'));
const probes: ChildProcess[] = [];
let nextPort = 20_000 + (process.pid % 10_000);

const startProbe = async (...args: string[]) => {
  const main = join(import.meta.dirname, '../src/main.ts');
  const child = spawn(process.execPath, [
    main,
    '--port',
    String(nextPort++),
    '--out',
    temp,
    ...args,
  ]);
  probes.push(child);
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

const browser = await engine.launch();
const shared = await startProbe();

const open = async (
  url: string,
  prepare?: (page: Page) => Promise<unknown>,
) => {
  const isPhone = !url.includes('localhost');
  const context = await browser.newContext({
    viewport: isPhone
      ? { width: 375, height: 740 }
      : { width: 1100, height: 900 },
  });
  const page = await context.newPage();
  await prepare?.(page);
  await page.goto(url);
  return page;
};

const shoot = async (page: Page, name: string) => {
  if (!values.screenshots) return;
  await mkdir(values.screenshots, { recursive: true });
  const path = join(values.screenshots, `${name}.png`);
  await page.screenshot({ path, fullPage: true });
};

const expectResult = async (page: Page, ...texts: string[]) => {
  const card = page.locator('#results section').first();
  await card.waitFor({ timeout: 70_000 });
  const content = (await card.textContent()) ?? '';
  for (const text of texts)
    if (!content.includes(text))
      throw new Error(`Нет текста «${text}» в:\n${content}`);
  const width = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  if (width > 0) throw new Error(`Страница шире экрана на ${width}px`);
};

/** From here the phone has no HTTP to the machine, as on mobile internet. */
const leaveWifi = (page: Page) =>
  page.route('**/api/**', (route) => route.abort());

const openMobile = async (
  url: string,
  prepare?: (page: Page) => Promise<unknown>,
) => {
  const page = await open(url, prepare);
  await page.click('#mobile');
  await page.click('#switched');
  await page.getByText('всё ещё видит машину').waitFor();
  await shoot(page, 'mobile-switch');
  await leaveWifi(page);
  await page.click('#switched');
  return page;
};

const enterCode = async (phone: Page, computer: Page) => {
  await phone.locator('#code-step').waitFor({ timeout: 15_000 });
  const code = (await phone.textContent('#code'))!;
  const typo = (code[0] === '0' ? '1' : '0') + code.slice(1);
  await computer.fill('#code-input', typo);
  await computer.click('#code-form button');
  await computer.getByText('Код не подошёл').waitFor();
  await computer.fill('#code-input', code.toLowerCase().replaceAll('-', ' '));
  await computer.click('#code-form button');
  await computer.getByText('Код принят').waitFor();
};

const scenarios: Record<string, () => Promise<void>> = {
  'компьютер соединяется': async () => {
    const page = await open(shared.local);
    await page.click('#computer');
    await expectResult(page, 'Соединение есть', 'Скорость', 'напрямую');
    await shoot(page, 'computer-connected');
  },

  'телефон по Wi-Fi соединяется': async () => {
    const page = await open(shared.phone);
    await shoot(page, 'phone-start');
    await page.click('#wifi');
    await expectResult(page, 'Соединение есть', 'Телефон, тот же Wi-Fi');
    await shoot(page, 'phone-wifi-connected');
  },

  'мобильный: код, соединение и результат по каналу': async () => {
    const computer = await open(shared.local);
    const phone = await openMobile(shared.phone);
    await phone.locator('#code-step').waitFor({ timeout: 15_000 });
    await shoot(phone, 'mobile-code');
    await enterCode(phone, computer);
    await shoot(computer, 'computer-code-accepted');
    // The machine may reach the browser before this step.
    await phone.click('#entered', { timeout: 3000 }).catch(() => undefined);
    await expectResult(phone, 'Соединение есть', 'Состояние на машине: co');
  },

  'мобильный: код не введён, вторая попытка удалась': async () => {
    const computer = await open(shared.local);
    const phone = await openMobile(shared.phone);
    await phone.click('#entered', { timeout: 15_000 });
    await expectResult(phone, 'Соединения нет', 'ввели код', 'ещё не попал');
    await shoot(phone, 'mobile-failed');
    await phone.click('#mobile');
    await enterCode(phone, computer);
    await phone.click('#entered', { timeout: 3000 }).catch(() => undefined);
    await phone.locator('#results section').nth(1).waitFor();
    await expectResult(phone, 'Соединение есть');
  },

  'пакеты не доходят': async () => {
    // Addresses reserved for documentation, nothing answers there.
    const misdirect = (sdp: string) =>
      sdp.replace(/(a=candidate:(?:\S+ ){4})\S+/g, '$1192.0.2.1');
    const page = await open(shared.phone, async (page) => {
      await page.route('**/api/attempt', async (route) => {
        const response = await route.fetch();
        const offer = await response.json();
        const json = { ...offer, sdp: misdirect(offer.sdp) };
        await route.fulfill({ response, json });
      });
      await page.route('**/api/answer', (route) => {
        const answer = route.request().postDataJSON();
        const postData = { ...answer, sdp: misdirect(answer.sdp) };
        return route.continue({ postData });
      });
    });
    await page.click('#wifi');
    await expectResult(page, 'Соединения нет', 'пакеты не дошли');
    await shoot(page, 'checks-failed');
  },

  'STUN недоступен': async () => {
    const probe = await startProbe('--stun', '127.0.0.1:9');
    const phone = await openMobile(probe.phone);
    await phone.getByText('Ни один STUN-сервер не ответил').waitFor();
    await expectResult(phone, 'Телефон не узнал свой внешний адрес');
    await shoot(phone, 'stun-unreachable');
  },

  'неверный секрет': async () => {
    const url = shared.phone.replace(/#.*/, '#wrong');
    const page = await open(url);
    await expectResult(page, 'не смогла обменяться', 'секрет в ссылке');
    await shoot(page, 'wrong-secret');
    for (const path of ['status', 'attempt', 'answer', 'code', 'report']) {
      const response = await fetch(new URL(`/api/${path}`, url), {
        method: 'POST',
        headers: { 'x-probe-secret': 'wrong' },
      });
      if (response.status !== 403) throw new Error(`${path} открыт`);
    }
    const other = await fetch(new URL('/main.ts', url));
    if (other.status !== 404) throw new Error('Отдаёт лишние файлы');
  },

  'канал оборвался': async () => {
    const probe = await startProbe();
    // Only the first message leaves, so the measurement cannot end before the kill.
    const page = await open(probe.phone, (page) =>
      page.addInitScript(() => {
        const { send } = RTCDataChannel.prototype;
        let sent = 0;
        RTCDataChannel.prototype.send = function (data: never) {
          if (sent++ === 0) send.call(this, data);
        };
      }),
    );
    await page.click('#wifi');
    await page.getByText('Канал открыт').waitFor();
    probe.child.kill('SIGKILL');
    await expectResult(page, 'оборвался', 'ещё не попал');
    await shoot(page, 'channel-closed');
  },

  'машина выключена до начала': async () => {
    const probe = await startProbe();
    const page = await open(probe.phone);
    await page.locator('#wifi').waitFor();
    probe.child.kill('SIGKILL');
    await page.click('#wifi');
    await expectResult(page, 'не смогла обменяться', 'не отвечает по HTTP');
  },

  'страница без WebRTC': async () => {
    const page = await open(shared.phone, (page) =>
      page.addInitScript(() =>
        Reflect.deleteProperty(window, 'RTCPeerConnection'),
      ),
    );
    await page.click('#wifi');
    await expectResult(page, 'не умеет WebRTC');
  },

  'нет своих адресов': async () => {
    const page = await open(shared.phone, (page) =>
      page.addInitScript(() => {
        const Native = RTCPeerConnection;
        // Without TURN this policy leaves nothing to gather.
        window.RTCPeerConnection = class extends Native {
          constructor() {
            super({ iceTransportPolicy: 'relay' });
          }
        };
      }),
    );
    await page.click('#wifi');
    await expectResult(page, 'не нашёл ни одного своего адреса');
  },

  'подменён отпечаток машины': async () => {
    const page = await open(shared.phone, (page) =>
      page.route('**/api/attempt', async (route) => {
        const response = await route.fetch();
        const offer = await response.json();
        const sdp = offer.sdp.replace(
          /(fingerprint:sha-256 )(..)/,
          (_: string, name: string, byte: string) =>
            name + (byte === '00' ? '11' : '00'),
        );
        await route.fulfill({ response, json: { ...offer, sdp } });
      }),
    );
    await page.click('#wifi');
    await expectResult(page, 'защищённое соединение не установилось');
  },
};

try {
  await Promise.all(
    Object.entries(scenarios)
      .filter(([name]) => name.includes(values.only))
      .map(async ([name, scenario]) => {
        try {
          await scenario();
          console.log(`OK   ${name}`);
        } catch (error) {
          console.log(`FAIL ${name}\n${(error as Error).message}`);
          process.exitCode = 1;
        }
      }),
  );
} finally {
  await browser.close();
  for (const probe of probes) probe.kill();
  await rm(temp, { recursive: true, force: true });
}
