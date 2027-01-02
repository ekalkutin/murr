import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';

import { startDaemon } from './daemon.mjs';
import { startMcpServer } from './mcp-server.mjs';
import { interceptedCode, signInByHand, signInFrom } from './sign-in.mjs';
import { startWebServer } from './web-server.mjs';

const home = new URL('.run/sign-in-${process.pid}/', import.meta.url).pathname;
rmSync(home, { recursive: true, force: true });
mkdirSync(home, { recursive: true });
const step = async (name, run) => {
  const note = await run();
  console.log(`✓ ${name}${note ? `: ${note}` : ''}`);
};
const call = async (session, method = 'tools/call') => {
  const { server } = session;
  const response = await fetch(server.url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...Object.fromEntries(
        server.headers.map(({ name, value }) => [name, value]),
      ),
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params: { name: 'secret_word' },
    }),
  });
  return { status: response.status, ...(await response.json()) };
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const web = await startWebServer();
const mcp = await startMcpServer({ ttl: 60 });
const file = `${home}mcp-sign-ins.json`;
let daemon = await startDaemon({ file, serverUrl: mcp.url });

await step('Вход с компьютера', () => signInFrom({ web, daemon, mcp, file }));
await step('Вход с экрана телефона, в той же вкладке', () =>
  signInFrom({ web, daemon, mcp, file, device: 'Pixel 7' }),
);
await step('Код из журнала, чужой state и чужой iss не подходят', () =>
  interceptedCode({ web, daemon, mcp }),
);
await step(
  'Возврат на 127.0.0.1, браузер на том же компьютере: вставлять не надо',
  () => signInByHand({ web, daemon }),
);
await step(
  'То же с другого устройства: адрес вставили, сервер murr кода не видел',
  () => signInByHand({ web, daemon, isOtherDevice: true }),
);

await step('20 вызовов сразу после истечения: одно обновление', async () => {
  mcp.settings.ttl = 2;
  const session = daemon.openSession();
  await daemon.command('sign-out');
  await signInFrom({ web, daemon, mcp, file });
  await pause(2100);
  const before = mcp.stats.refreshed;
  const answers = await Promise.all(
    Array.from({ length: 20 }, () => call(session)),
  );
  assert.ok(answers.every(({ result }) => result && !result.isError));
  assert.equal(mcp.stats.refreshed - before, 1);
  assert.equal(mcp.stats.reused, 0);
  session.close();
  assert.equal((await call(session)).status, 403);
});
await step('Перезапуск daemon не требует входа', async () => {
  daemon.close();
  daemon = await startDaemon({ file, serverUrl: mcp.url });
  assert.ok((await call(daemon.openSession())).result);
});

await step(
  'Сервер входа лежит: вход не теряется, потом всё работает',
  async () => {
    await pause(2100);
    const session = daemon.openSession();
    mcp.settings.isDown = true;
    assert.equal((await call(session)).status, 503);
    mcp.settings.isDown = false;
    assert.ok((await call(session)).result);
  },
);
await step('Выход во время обновления не возвращает токен', async () => {
  await pause(2100);
  const pending = call(daemon.openSession());
  await pause(60);
  await daemon.command('sign-out');
  assert.ok((await pending).result.isError);
  assert.deepEqual(daemon.record(), {});
  await signInFrom({ web, daemon, mcp, file });
});
await step(
  'Вход отозвали на сервере: агент получает понятный ответ',
  async () => {
    mcp.revokeAll();
    const { result } = await call(daemon.openSession());
    assert.ok(result.isError);
    assert.equal(daemon.command('status').status, 'Нужно войти снова');
    return result.content[0].text;
  },
);
await step('Выход отзывает токен и стирает запись', async () => {
  await signInFrom({ web, daemon, mcp, file });
  const { refresh_token } = daemon.record().tokens;
  const client = daemon.record().client;
  await daemon.command('sign-out');
  assert.deepEqual(daemon.record(), {});
  const response = await fetch(`${mcp.origin}/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token,
      client_id: client.client_id,
    }),
  });
  assert.equal(response.status, 400);
});
await step(
  'Сервер без регистрации, своё приложение владельца с секретом',
  async () => {
    const app = {
      client_id: 'owner-app',
      client_secret: 'owner-secret',
      redirect_uris: [`${web.origin}/mcp-callback`],
    };
    const strict = await startMcpServer({ ttl: 2, app });
    const appFile = `${home}own-app.json`;
    const other = await startDaemon({
      file: appFile,
      serverUrl: strict.url,
      app: { ...app, issuer: strict.origin },
    });
    await signInFrom({ web, daemon: other, mcp: strict, file: appFile });
    await pause(2100);
    assert.ok((await call(other.openSession())).result);
    assert.equal(strict.stats.refreshed, 1);
    other.close();
    strict.close();
  },
);

daemon.close();
mcp.close();
web.close();
process.exit(0);
