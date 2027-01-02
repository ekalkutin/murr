/* oxlint-disable no-console */
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { renderSVG, renderUnicodeCompact } from 'uqr';

import { createMachine, warningsFor } from './machine.ts';
import { inspectNetwork } from './network.ts';
import { createProbeServer } from './server.ts';
import type { AttemptResult } from './shared.ts';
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
const port = Number(values.port);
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
const network = await inspectNetwork(values.stun);
const machine = createMachine(network, save);
const warnings = warningsFor(network);

const lanAddress = values.host ?? network.lanAddress;
const phoneUrl = lanAddress && `http://${lanAddress}:${port}/#${secret}`;
const server = {
  secret,
  stunServers: values.stun,
  machine,
  results: () => [...results.values()],
  status: {
    warnings,
    phoneUrl,
    phoneQrSvg: phoneUrl && renderSVG(phoneUrl),
  },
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

for (const { server: name, mapped, error } of network.stun)
  console.log(`  STUN ${name}: ${mapped ?? error}`);
for (const warning of warnings) console.log(`\n! ${warning}`);
console.log(`\nНа компьютере: http://localhost:${port}/#${secret}`);
if (phoneUrl)
  console.log(
    `На телефоне:   ${phoneUrl}\n\n${renderUnicodeCompact(phoneUrl)}`,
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
setTimeout(
  () => {
    console.log('Время вышло, проба остановлена.');
    stop();
  },
  Number(values.minutes) * 60_000,
);
