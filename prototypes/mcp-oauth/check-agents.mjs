// Настоящие Claude Code и Codex: через прокси daemon и, для сравнения, с токеном в заголовке сессии.
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';

import { openAgent } from './agent.mjs';
import { startDaemon } from './daemon.mjs';
import { startFakeApi } from './fake-api.mjs';
import { startMcpServer } from './mcp-server.mjs';

const home = new URL(`.run/agents${process.argv[2] ?? ''}/`, import.meta.url)
  .pathname;
rmSync(home, { recursive: true, force: true });
mkdirSync(home, { recursive: true });

const api = await startFakeApi();
const mcp = await startMcpServer({
  ttl: 12,
  readOnly: !process.argv.includes('--writes'),
});
const daemon = await startDaemon({
  file: `${home}mcp-sign-ins.json`,
  serverUrl: mcp.url,
});
// Страница входа проверена отдельно, здесь её нажимает сам скрипт.
const { url } = await daemon.command('start-sign-in', {
  webOrigin: 'http://localhost:1',
});
const allowed = await fetch(`${url}&allow`, { redirect: 'manual' });
assert.deepEqual(
  await daemon.command('finish-sign-in', {
    query: new URL(allowed.headers.get('location')).search,
  }),
  {},
);

const first = daemon.record().tokens;
const direct = {
  type: 'http',
  name: 'demo',
  url: mcp.url,
  headers: [{ name: 'Authorization', value: `Bearer ${first.access_token}` }],
};
const proxied = { claude: daemon.openSession(), codex: daemon.openSession() };
const agents = {};
const closeAll = () => Object.values(agents).forEach((agent) => agent.close());
process.on('exit', closeAll);
const started = Date.now();
await Promise.all(
  ['claude', 'codex'].flatMap((kind) =>
    [
      ['proxy', proxied[kind].server],
      ['header', direct],
    ].map(async ([way, server]) => {
      agents[`${kind} ${way}`] = await openAgent({
        kind,
        home: `${home}${kind}-${way}`,
        api: api.origin,
        mcpServers: [server],
      });
    }),
  ),
);
console.log(`сессии открыты за ${Date.now() - started} мс`);

const visibleIn = (secret) =>
  readdirSync('/proc')
    .filter((pid) => /^\d+$/.test(pid))
    .some((pid) => {
      try {
        return readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(secret);
      } catch {
        return false;
      }
    });
console.log(
  'токен сессии с заголовком виден в ps:',
  visibleIn(first.access_token),
);
console.log(
  'настоящий токен виден агентам через прокси:',
  JSON.stringify(proxied).includes(first.access_token),
);

const askAll = async (title) => {
  console.log(`\n${title}`);
  const names = Object.keys(agents).sort();
  const answers = await Promise.all(
    names.map((name) =>
      agents[name].ask().catch((error) => `ERROR ${error.message}`),
    ),
  );
  names.forEach((name, index) =>
    console.log(`  ${name.padEnd(14)} ${answers[index].slice(0, 400)}`),
  );
  return Object.fromEntries(names.map((name, index) => [name, answers[index]]));
};
const ok = (answer) => assert.match(answer, /pineapple/);

const before = await askAll('Токен свежий');
Object.values(before).forEach(ok);
await new Promise((resolve) =>
  setTimeout(resolve, Math.max(0, first.expiresAt + 500 - Date.now())),
);

const after = await askAll('Токен истёк, те же сессии, все сразу');
ok(after['claude proxy']);
ok(after['codex proxy']);
console.log(
  'обновлений:',
  mcp.stats.refreshed,
  'повторов refresh:',
  mcp.stats.reused,
);
assert.deepEqual([mcp.stats.refreshed, mcp.stats.reused], [1, 0]);

mcp.revokeAll();
await askAll('Вход отозван на сервере');
console.log(
  '\nразрешений спросили:',
  Object.entries(agents)
    .map(([name, agent]) => `${name} ${agent.approvals()}`)
    .join(', '),
);
console.log('запросы к API:', [...api.seen.paths].join(', '));
process.exit(0);
