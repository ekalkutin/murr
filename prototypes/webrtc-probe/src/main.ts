/* oxlint-disable no-console */
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { release } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { renderSVG, renderUnicodeCompact } from 'uqr';

import { createMachine, warningsFor } from './machine.ts';
import { watchNetwork } from './network.ts';
import { createProbeServer } from './server.ts';
import type { AttemptResult, FirewallCommands } from './shared.ts';
import { summarize } from './summary.ts';

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '8790' },
    // Address the phone opens. By default the first private one of this machine.
    host: { type: 'string' },
    stun: {
      type: 'string',
      multiple: true,
      default: [
        'stun.netbird.io:443',
        'stun.freeswitch.org:3478',
        'stun.sipnet.net:3478',
        'stun.l.google.com:19302',
      ],
    },
    minutes: { type: 'string', default: '60' },
    out: { type: 'string', default: join(import.meta.dirname, '../results') },
  },
});

const secret = randomBytes(16).toString('base64url');

const readNumber = (name: 'port' | 'minutes', max: number) => {
  const number = Number(values[name]);
  if (Number.isInteger(number) && number >= 1 && number <= max) return number;
  console.error(`--${name}: нужно целое число от 1 до ${max}`);
  process.exit(1);
};
const port = readNumber('port', 65_535);
const minutes = readNumber('minutes', 24 * 60);
const results = new Map<string, AttemptResult>();

const save = (result: AttemptResult) => {
  const isNew = !results.has(result.id) || !results.get(result.id)!.page;
  results.set(result.id, structuredClone(result));
  if (isNew && result.page) console.log(`\n${summarize(result)}`);
  const name = `${result.startedAt.replace(/[:.]/g, '-')}-${result.mode}.json`;
  writeFile(join(values.out, name), JSON.stringify(result, null, 2)).catch(
    (error: Error) => console.error('Не сохранено:', error.message),
  );
};

await mkdir(values.out, { recursive: true });
console.log('Проверяю сеть этой машины…');
const network = await watchNetwork(values.stun, values.host);
const machine = createMachine(network, save);
const { home, stun } = network.latest();
const lanAddress = home.address;
const phoneUrl = lanAddress && `http://${lanAddress}:${port}/#${secret}`;
const phoneQrSvg = phoneUrl && renderSVG(phoneUrl);

const WSL_VM_CREATOR = '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}';
/** In the mirrored mode of WSL the phone cannot open the page without this rule. */
const firewall: FirewallCommands | undefined =
  /microsoft/i.test(release()) && home.subnet
    ? {
        open: `New-NetFirewallHyperVRule -Name MurrProbe -DisplayName 'Murr probe' -Direction Inbound -Action Allow -VMCreatorId '${WSL_VM_CREATOR}' -Protocol TCP -LocalPorts ${port} -RemoteAddresses ${home.subnet}`,
        close: 'Remove-NetFirewallHyperVRule -Name MurrProbe',
        check: 'Get-NetFirewallHyperVRule -Name MurrProbe',
      }
    : undefined;

const server = {
  secret,
  stunServers: values.stun,
  machine,
  results: () => [...results.values()],
  status: async () => ({
    warnings: warningsFor({
      ...network.latest(),
      ...(await network.currentRoute()),
    }),
    phoneUrl,
    phoneQrSvg,
    firewall,
  }),
};

// Only the computer itself and the home network, not VPN and Docker addresses.
const addresses = new Set(['127.0.0.1', ...(lanAddress ? [lanAddress] : [])]);
const servers = await Promise.all(
  [...addresses].map(async (address) => {
    const http = await createProbeServer(server);
    await new Promise<void>((resolve, reject) => {
      http.once('error', reject);
      http.listen(port, address, resolve);
    }).catch((error: NodeJS.ErrnoException) => {
      console.error(
        error.code === 'EADDRINUSE'
          ? `Порт ${port} занят. Укажите другой: --port 8791`
          : error.message,
      );
      process.exit(1);
    });
    return http;
  }),
);

for (const { server: name, mapped, error } of stun)
  console.log(`  STUN ${name}: ${mapped ?? error}`);
for (const warning of warningsFor(network.latest()))
  console.log(`\n! ${warning}`);
console.log(`\nНа компьютере: http://localhost:${port}/#${secret}`);
if (phoneUrl)
  console.log(
    `На телефоне:   ${phoneUrl}\n\n${renderUnicodeCompact(phoneUrl)}`,
  );
if (firewall)
  console.log(
    `\nЕсли телефон не открывает страницу, в PowerShell от администратора:\n${firewall.open}\nПосле проверки удалите правило:\n${firewall.close}\nПроверьте, что его нет (команда должна ответить ошибкой):\n${firewall.check}`,
  );
console.log(`\nРезультаты: ${values.out}\nОстановить: Ctrl+C`);

const stop = () => {
  machine.close();
  for (const http of servers) {
    http.close();
    http.closeAllConnections();
  }
  process.exit();
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
setTimeout(() => {
  console.log('Время вышло, проба остановлена.');
  stop();
}, minutes * 60_000);
