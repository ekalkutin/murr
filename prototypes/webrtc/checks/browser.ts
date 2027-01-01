import { execFile } from 'node:child_process';
import { parseArgs, promisify } from 'node:util';

import { chromium, firefox, webkit, type Page } from 'playwright-core';

import type { Murr } from '../src/client.ts';

declare const murr: Murr;

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:8787/?daemon=dev' },
    browser: { type: 'string', default: 'chromium' },
    // Attaches to a running Electron window instead of launching a browser.
    cdp: { type: 'string' },
    // Sends the file through the connection of the chat.
    shared: { type: 'boolean', default: false },
    // Shell command that breaks the network, for example moves the container to another one.
    switch: { type: 'string' },
    megabytes: { type: 'string', default: '100' },
  },
});

const engine = { chromium, firefox, webkit }[values.browser];
if (!engine) throw new Error(`Unknown browser ${values.browser}`);

const check = (name: string, passed: boolean, detail: unknown = '') => {
  console.log(`${passed ? 'OK  ' : 'FAIL'} ${name}`, detail);
  if (!passed) process.exitCode = 1;
};

const state = (page: Page) => page.evaluate(() => murr.state());
const contiguous = (seqs: number[]) =>
  seqs.every((seq, index) => seq === index + 1);
const percentile = (numbers: number[], share: number) =>
  numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length * share)] ?? NaN;

const browser = values.cdp
  ? await chromium.connectOverCDP(values.cdp)
  : await engine.launch();
const open = async () => {
  const window = values.cdp && browser.contexts()[0]?.pages()[0];
  const page = window || (await browser.newPage());
  page.on('pageerror', (error) => check('page error', false, error.message));
  if (!window) await page.goto(values.url);
  await page.waitForFunction(() => murr.state().status === 'connected', null, {
    timeout: 15_000,
  });
  return page;
};

const page = await open();
const connected = await state(page);
check('connects', true, {
  version: browser.version(),
  ms: Math.round(connected.connectTimes[0]!),
  pair: await page.evaluate(() => murr.selectedPair()),
});

if (!values.cdp) {
  const second = await open();
  await page.waitForTimeout(500);
  const before = (await state(page)).seqs.length;
  await page.evaluate(() => murr.sendCommand('Привет', 5));
  await second.waitForFunction(
    (length) => murr.state().seqs.length >= length,
    before + 6,
  );
  await page.waitForFunction(
    (length) => murr.state().seqs.length >= length,
    before + 6,
  );
  const [first, other] = [await state(page), await state(second)];
  check(
    'two clients see one journal and the stream',
    first.seqs.length === other.seqs.length &&
      contiguous(other.seqs) &&
      other.deltas > 0,
    { events: other.seqs.length, deltas: other.deltas },
  );
  await second.close();
}

if (values.switch) {
  const replies = 300;
  const start = (await state(page)).seqs.length;
  await page.evaluate((count) => murr.sendCommand('Долгая', count), replies);
  await page.waitForTimeout(2000);
  const connections = (await state(page)).connectTimes.length;
  const lostAt = Date.now();
  // The command leaves in the dead channel and has to be repeated in the new one.
  await promisify(execFile)('sh', ['-c', values.switch]);
  await page.evaluate(() => murr.sendCommand('Во время обрыва', 0));
  await page.waitForFunction(
    (count) => murr.state().connectTimes.length > count && !murr.state().unsent,
    connections,
    { timeout: 90_000 },
  );
  const seconds = (Date.now() - lostAt) / 1000;
  await page.waitForFunction(
    (length) => murr.state().seqs.length >= length,
    start + replies + 2,
    { timeout: 90_000 },
  );
  const { seqs, commands } = await state(page);
  check(
    'survives the switch without losses and duplicates',
    contiguous(seqs) && new Set(commands).size === commands.length,
    {
      seconds,
      events: seqs.length,
      pair: await page.evaluate(() => murr.selectedPair()),
    },
  );
}

const size = Number(values.megabytes) * 2 ** 20;
if (size) {
  const idle = (await state(page)).roundTrips;
  const { seconds, inOrder } = await page.evaluate(
    ([bytes, own]) => murr.download(bytes, { ownConnection: own }),
    [size, !values.shared] as const,
  );
  const { roundTrips, daemonMemoryMb, connectTimes } = await state(page);
  const busy = roundTrips.slice(idle.length);
  check('downloads the file in order', inOrder, {
    sharedConnection: values.shared,
    megabytesPerSecond: Math.round(Number(values.megabytes) / seconds),
    seconds: Math.round(seconds),
    daemonMemoryMb,
    idleRoundTripMs: Math.round(percentile(idle, 0.5)),
    busyRoundTripMs: Math.round(percentile(busy, 0.5)),
    worstRoundTripMs: Math.round(Math.max(...busy)),
    connections: connectTimes.length,
  });
}

await browser.close();
