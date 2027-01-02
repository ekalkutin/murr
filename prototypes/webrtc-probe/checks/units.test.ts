import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseReport } from '../src/report.ts';
import {
  decodeAddress,
  encodeAddress,
  type AttemptResult,
  type MachineReport,
  type PageReport,
} from '../src/shared.ts';
import { judge, summarize } from '../src/summary.ts';

const page: PageReport = {
  isConnected: false,
  failure: 'checks-failed',
  localCandidates: ['srflx 203.0.113.2:5000'],
  stunErrors: [],
  browser: '',
  pressedAt: 5000,
  endedAt: 20_000,
};
const machine: MachineReport = {
  state: 'failed',
  localCandidates: ['srflx 198.51.100.2:4000'],
  remoteCandidates: [],
  egress: 'home',
  codeEnteredAt: 1000,
};
const mobile = (
  changes: {
    page?: Partial<PageReport>;
    machine?: Partial<MachineReport>;
  } = {},
): AttemptResult => ({
  id: '',
  startedAt: '',
  mode: 'mobile',
  isHinted: false,
  page: { ...page, ...changes.page },
  machine: { ...machine, ...changes.machine },
});
const connected = { isConnected: true, failure: undefined };

test('a valid mobile check gives an answer', () => {
  assert.equal(judge(mobile()).kind, 'bad');
  const direct = mobile({ page: connected, machine: { path: 'internet' } });
  assert.equal(judge(direct).kind, 'good');
  assert.doesNotMatch(judge(direct).text, /VPN/);
});

test('an answer behind VPN names this setup', () => {
  const setup = /через VPN; домашняя сеть без VPN не проверена/;
  const failed = judge(mobile({ machine: { egress: 'vpn' } }));
  assert.equal(failed.kind, 'bad');
  assert.match(failed.text, setup);
  const direct = judge(
    mobile({ page: connected, machine: { path: 'internet', egress: 'vpn' } }),
  );
  assert.equal(direct.kind, 'good');
  assert.match(direct.text, setup);
});

test('an invalid mobile check says nothing about TURN', () => {
  const invalid = [
    { ...mobile(), machine: undefined },
    mobile({ machine: { codeEnteredAt: undefined } }),
    mobile({ machine: { localCandidates: ['host 192.168.1.2:4000'] } }),
    mobile({ machine: { isRouteChanged: true } }),
    mobile({ page: { wifiCandidates: ['srflx 203.0.113.2:4999'] } }),
    mobile({ machine: { egress: 'unknown' } }),
    mobile({ page: { pressedAt: 31_000, endedAt: 46_000 } }),
    mobile({ page: { pressedAt: undefined } }),
    mobile({ machine: { codeEnteredAt: 6000 } }),
    mobile({ page: { failure: 'page-hidden' } }),
    mobile({ page: { localCandidates: ['srflx 198.51.100.2:5000'] } }),
    mobile({ page: connected, machine: { path: 'lan' } }),
    mobile({ page: connected, machine: { path: 'vpn' } }),
    mobile({
      page: connected,
      machine: { path: 'internet', isRouteChanged: true },
    }),
    mobile({
      page: { isConnected: true, failure: 'channel-closed' },
      machine: { path: 'internet' },
    }),
  ];
  for (const result of invalid)
    assert.equal(judge(result).kind, 'invalid', JSON.stringify(result));
});

test('a channel that opened by itself counts from the code', () => {
  const early = summarize(
    mobile({
      page: { ...connected, pressedAt: undefined, openedAt: 1300 },
      machine: { path: 'internet' },
    }),
  );
  assert.match(early, /Подключение: 300 мс от ввода кода/);
  assert.match(early, /Канал открылся до кнопки/);
  assert.doesNotMatch(early, /Кнопку нажали/);
});

test('a code returns the address and rejects typos', () => {
  const code = encodeAddress('203.0.113.7', 65_535, 'attempt');
  assert.match(code, /^\w{4}-\w{4}-\w{4}$/);
  assert.deepEqual(decodeAddress(code.toLowerCase(), 'attempt'), {
    address: '203.0.113.7',
    port: 65_535,
  });

  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let typos = 0;
  let accepted = 0;
  for (let attempt = 0; attempt < 200; attempt++) {
    const letters = encodeAddress('203.0.113.7', 5000, `${attempt}`);
    for (let index = 0; index < letters.length; index++)
      for (const letter of alphabet) {
        if (letters[index] === '-' || letters[index] === letter) continue;
        const typo =
          letters.slice(0, index) + letter + letters.slice(index + 1);
        typos++;
        if (decodeAddress(typo, `${attempt}`)) accepted++;
      }
  }
  assert.ok(accepted / typos < 0.001, `${accepted} of ${typos}`);

  let foreign = 0;
  for (let attempt = 0; attempt < 20_000; attempt++)
    if (decodeAddress(code, `other-${attempt}`)) foreign++;
  assert.ok(foreign / 20_000 < 0.001, `${foreign} of 20000`);
});

test('a report keeps only known fields without control characters', () => {
  const report = parseReport({
    ...page,
    browser: `\u001b[2J${'x'.repeat(1000)}`,
    detail: 42,
    connectMs: '1',
    failure: 'made-up',
    stunErrors: Array.from({ length: 100 }, () => 'a\nb'),
    extra: 'x',
  });
  assert.equal(report.browser.length, 300);
  assert.ok(!report.browser.includes('\u001b'));
  assert.equal(report.detail, undefined);
  assert.equal(report.connectMs, undefined);
  assert.equal(report.failure, 'unknown');
  assert.equal(report.stunErrors.length, 30);
  assert.equal(report.stunErrors[0], 'a b');
  assert.ok(!('extra' in report));
  assert.throws(() => parseReport(null));
});
