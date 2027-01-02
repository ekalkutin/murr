// Вход со страницы murr настоящим браузером и проверка того, что видит сервер.
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';

import { chromium, devices } from 'playwright-core';

const machineAt = (web, daemon) =>
  `${web.origin}/#machine=${encodeURIComponent(daemon.origin)}`;
const waitFor = (page, text) =>
  page.waitForFunction(
    (t) => document.querySelector('#status')?.textContent.includes(t),
    text,
    { timeout: 10_000 },
  );

export const signInFrom = async ({ web, daemon, mcp, device, file }) => {
  const browser = await chromium.launch();
  const page = await (
    await browser.newContext(device ? devices[device] : {})
  ).newPage();
  await page.goto(machineAt(web, daemon));
  await page.click('#sign-in');
  await page.click('#allow');
  await waitFor(page, 'Вход выполнен');
  assert.equal(new URL(page.url()).search, '');
  await browser.close();

  const { client, tokens } = daemon.record();
  const seen = web.log.join('\n');
  const line = web.log.findLast((entry) => entry.includes('/mcp-callback'));
  const query = new URL(line.split(' ')[1], web.origin).searchParams;
  console.log('   сервер murr видит:', [...query.keys()].join(', '));
  for (const secret of [
    tokens.access_token,
    tokens.refresh_token,
    client.client_id,
    'code_verifier',
  ])
    assert.ok(!seen.includes(secret));
  assert.equal((await stat(file)).mode & 0o777, 0o600);

  const steal = (extra) =>
    fetch(`${mcp.origin}/token`, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: query.get('code'),
        client_id: client.client_id,
        redirect_uri: `${web.origin}/mcp-callback`,
        ...extra,
      }),
    }).then((response) => response.status);
  assert.ok([400, 401].includes(await steal({ code_verifier: 'guess' })));
  assert.deepEqual(
    await daemon.command('finish-sign-in', { query: `?${query}` }),
    { error: 'unknown-sign-in' },
  );
};

/** Перехваченный до обмена код: без verifier он не меняется на токен. */
export const interceptedCode = async ({ web, daemon, mcp }) => {
  const { url } = await daemon.command('start-sign-in', {
    webOrigin: web.origin,
  });
  const allowed = await fetch(`${url}&allow`, { redirect: 'manual' });
  const back = new URL(allowed.headers.get('location'));
  const clientId = new URL(url).searchParams.get('client_id');
  const stolen = await fetch(`${mcp.origin}/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: back.searchParams.get('code'),
      client_id: clientId,
      redirect_uri: `${web.origin}/mcp-callback`,
      code_verifier: back.searchParams.get('state'),
    }),
  });
  assert.equal(stolen.status, 400);
  const foreign = new URLSearchParams(back.search);
  foreign.set('state', 'foreign');
  assert.deepEqual(
    await daemon.command('finish-sign-in', { query: foreign.toString() }),
    { error: 'unknown-sign-in' },
  );
  const mixedUp = new URLSearchParams(back.search);
  mixedUp.set('iss', 'https://evil.example');
  assert.deepEqual(
    await daemon.command('finish-sign-in', { query: mixedUp.toString() }),
    { error: 'IssuerMismatchError' },
  );
};

export const signInByHand = async ({ web, daemon, isOtherDevice }) => {
  const before = web.log.length;
  const browser = await chromium.launch();
  const context = await browser.newContext();
  context.setDefaultTimeout(8_000);
  const page = await context.newPage();
  // На другом устройстве по этому адресу никого нет.
  if (isOtherDevice)
    await page.route('http://127.0.0.1:28418/**', (route) =>
      route.abort('connectionrefused'),
    );
  const returned = page.waitForRequest(/:28418/);
  await page.goto(machineAt(web, daemon));
  await page.click('#by-hand');
  await page.click('#allow');
  const address = (await returned).url();
  if (isOtherDevice) {
    const murr = await context.newPage();
    await murr.goto(machineAt(web, daemon));
    await murr.fill('#address', address);
    await murr.click('#paste button');
    await waitFor(murr, 'Вход выполнен');
  } else await waitFor(page, 'Вход выполнен');
  await browser.close();
  assert.ok(!web.log.slice(before).some((entry) => entry.includes('code')));
};
