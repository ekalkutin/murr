// Часть daemon: вход, хранение, обновление токенов и локальный прокси для агентов.
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { chmod, rename, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';

import {
  auth,
  discoverOAuthServerInfo,
  refreshAuthorization,
} from '@modelcontextprotocol/client';

import { json, listen, readBody } from './lib.mjs';

const LOOPBACK_PORT = 28418;
const SIGN_IN_LIFETIME_MS = 10 * 60_000;
const RENEW_BEFORE_MS = 1_000;
const FORWARDED = [
  'accept',
  'content-type',
  'mcp-session-id',
  'mcp-protocol-version',
  'mcp-method',
  'mcp-name',
  'last-event-id',
];
const RETURNED = ['content-type', 'mcp-session-id', 'cache-control'];

export const startDaemon = async ({
  file,
  serverUrl,
  app,
  port: wantedPort,
}) => {
  let record = {};
  try {
    record = JSON.parse(readFileSync(file, 'utf8'));
  } catch {}
  const attempts = new Map();
  const sessions = new Set();
  let renewal = null;
  let generation = 0;
  let loopback = null;

  const save = async (next) => {
    record = next;
    await writeFile(`${file}.new`, JSON.stringify(next), { mode: 0o600 });
    await chmod(`${file}.new`, 0o600);
    await rename(`${file}.new`, file);
  };
  const withExpiry = (tokens) => ({
    ...tokens,
    expiresAt: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : null,
  });

  const startSignIn = async ({ webOrigin, byHand }) => {
    const state = randomUUID();
    const redirectUrl = byHand
      ? `http://127.0.0.1:${LOOPBACK_PORT}/callback`
      : `${webOrigin}/mcp-callback`;
    const attempt = { until: Date.now() + SIGN_IN_LIFETIME_MS };
    attempt.provider = {
      redirectUrl,
      clientMetadata: {
        client_name: 'Murr',
        redirect_uris: [redirectUrl],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        application_type: byHand ? 'native' : 'web',
      },
      state: () => state,
      clientInformation: () => app ?? attempt.client,
      saveClientInformation: (client) => void (attempt.client = client),
      tokens: () => undefined,
      saveTokens: (tokens) => void (attempt.tokens = tokens),
      saveCodeVerifier: (verifier) => void (attempt.verifier = verifier),
      codeVerifier: () => attempt.verifier,
      saveDiscoveryState: (discovery) => void (attempt.discovery = discovery),
      discoveryState: () => attempt.discovery,
      redirectToAuthorization: (url) => void (attempt.url = url.href),
    };
    await auth(attempt.provider, { serverUrl });
    attempts.set(state, attempt);
    if (byHand) await listenForReturn();
    return { url: attempt.url };
  };

  /** Браузер на этом же компьютере вернётся сам. В WSL закрытый порт не отказывает, а молчит. */
  const listenForReturn = async () => {
    loopback ??= (
      await listen(async (request, response) => {
        const { pathname, search } = new URL(request.url, 'http://127.0.0.1');
        if (pathname !== '/callback') return json(response, 404, {});
        const { error } = await finishSignIn({ query: search });
        response
          .writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'referrer-policy': 'no-referrer',
          })
          .end(
            `<p id="status">${error ? 'Не вышло' : 'Вход выполнен, вернитесь в Murr'}</p>`,
          );
      }, LOOPBACK_PORT)
    ).server;
    setTimeout(stopListening, SIGN_IN_LIFETIME_MS).unref();
  };
  const stopListening = () => {
    loopback?.close();
    loopback = null;
  };

  const finishSignIn = async ({ query }) => {
    const answer = new URLSearchParams(query);
    const attempt = attempts.get(answer.get('state'));
    attempts.delete(answer.get('state'));
    if (!attempt || attempt.until < Date.now())
      return { error: 'unknown-sign-in' };
    if (!answer.get('code')) return { error: 'refused' };
    try {
      await auth(attempt.provider, {
        serverUrl,
        authorizationCode: answer.get('code'),
        iss: answer.get('iss') ?? undefined,
      });
    } catch (error) {
      return { error: error.constructor.name };
    }
    stopListening();
    generation++;
    await save({
      client: app ?? attempt.client,
      tokens: withExpiry(attempt.tokens),
    });
    return {};
  };

  const renew = async () => {
    const started = generation;
    const { authorizationServerUrl, authorizationServerMetadata } =
      await discoverOAuthServerInfo(serverUrl);
    try {
      const tokens = await refreshAuthorization(authorizationServerUrl, {
        metadata: authorizationServerMetadata,
        clientInformation: record.client,
        refreshToken: record.tokens.refresh_token,
        resource: new URL(serverUrl),
      });
      // Пока ждали ответа, владелец мог выйти или войти заново.
      if (started === generation)
        await save({
          ...record,
          tokens: withExpiry({ ...record.tokens, ...tokens }),
        });
    } catch (error) {
      if (!/invalid_grant/.test(`${error.code} ${error.message}`)) throw error;
      if (started === generation)
        await save({ client: record.client, needsSignIn: true });
    }
  };
  /** Одно обновление на всех: refresh одноразовый, второй запрос отозвал бы вход. */
  const freshToken = async (rejected) => {
    const { tokens } = record;
    if (!tokens) return null;
    const isStale =
      tokens.access_token === rejected ||
      (tokens.expiresAt && tokens.expiresAt - RENEW_BEFORE_MS < Date.now());
    if (isStale) await (renewal ??= renew().finally(() => (renewal = null)));
    return record.tokens?.access_token ?? null;
  };

  const signOut = async () => {
    const { client, tokens } = record;
    generation++;
    await save({});
    if (!tokens) return {};
    const { authorizationServerMetadata: metadata } =
      await discoverOAuthServerInfo(serverUrl);
    await fetch(metadata.revocation_endpoint, {
      method: 'POST',
      body: new URLSearchParams({
        token: tokens.refresh_token,
        client_id: client.client_id,
        ...(client.client_secret && { client_secret: client.client_secret }),
      }),
    });
    return {};
  };

  const commands = {
    status: () => ({
      status: record.tokens
        ? 'Вход выполнен'
        : record.needsSignIn
          ? 'Нужно войти снова'
          : 'Нужно войти',
    }),
    'start-sign-in': startSignIn,
    'finish-sign-in': finishSignIn,
    'sign-out': signOut,
  };

  const proxy = async (request, response) => {
    // Страница в браузере всегда шлёт Origin, агенту он не нужен.
    const key = request.headers.authorization?.replace('Bearer ', '');
    if (request.headers.origin || !sessions.has(key))
      return json(response, 403, {});
    const body =
      request.method === 'POST' ? await readBody(request) : undefined;
    const headers = Object.fromEntries(
      FORWARDED.flatMap((name) =>
        request.headers[name] ? [[name, request.headers[name]]] : [],
      ),
    );
    const controller = new AbortController();
    response.on('close', () => controller.abort());
    const forward = (token) =>
      fetch(serverUrl, {
        method: request.method,
        headers: { ...headers, authorization: `Bearer ${token}` },
        body,
        redirect: 'error',
        signal: controller.signal,
      });

    let token;
    let answer;
    try {
      token = await freshToken();
      answer = token && (await forward(token));
      if (answer?.status === 401) {
        // До работы дело не дошло, поэтому повтор безопасен.
        await answer.body?.cancel();
        token = await freshToken(token);
        answer = token && (await forward(token));
      }
    } catch {
      return json(response, 503, {
        error: 'The MCP server or its sign-in server is unreachable',
      });
    }
    // 401 отдавать нельзя: CLI начал бы собственный вход.
    if (!answer || answer.status === 401) return needsSignIn(response, body);
    response.writeHead(
      answer.status,
      Object.fromEntries(
        RETURNED.flatMap((name) =>
          answer.headers.has(name) ? [[name, answer.headers.get(name)]] : [],
        ),
      ),
    );
    if (answer.body)
      Readable.fromWeb(answer.body)
        .on('error', () => response.destroy())
        .pipe(response);
    else response.end();
  };
  const needsSignIn = (response, body) => {
    const { id, method } = body?.length ? JSON.parse(body.toString()) : {};
    const text =
      'Вход в этот MCP-сервер закончился. Попросите владельца войти снова в Murr: «MCP-серверы» → «Войти».';
    return json(response, 200, {
      jsonrpc: '2.0',
      id: id ?? null,
      ...(method === 'tools/call'
        ? { result: { isError: true, content: [{ type: 'text', text }] } }
        : { error: { code: -32001, message: text } }),
    });
  };

  const { server, port } = await listen(async (request, response) => {
    if (request.url === '/mcp/demo') return proxy(request, response);
    if (request.url !== '/channel') return json(response, 404, {});
    const cors = { 'access-control-allow-origin': '*' };
    const { type, ...body } = JSON.parse((await readBody(request)).toString());
    return json(response, 200, await commands[type](body), cors);
  }, wantedPort);

  return {
    origin: `http://127.0.0.1:${port}`,
    record: () => record,
    attempts,
    command: (type, body) => commands[type](body ?? {}),
    /** Что daemon добавляет в `mcpServers` сессии. Ключ живёт, пока жива сессия. */
    openSession: () => {
      const key = randomBytes(32).toString('base64url');
      sessions.add(key);
      return {
        server: {
          type: 'http',
          name: 'demo',
          url: `http://127.0.0.1:${port}/mcp/demo`,
          headers: [{ name: 'Authorization', value: `Bearer ${key}` }],
        },
        close: () => sessions.delete(key),
      };
    },
    close: () => {
      stopListening();
      server.closeAllConnections();
      server.close();
    },
  };
};
