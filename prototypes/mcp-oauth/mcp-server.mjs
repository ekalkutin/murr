// Чужой MCP-сервер и его сервер входа. Токены короткие, refresh одноразовый:
// повтор старого отзывает весь вход, как требует OAuth 2.1 для public client.
import { createHash, randomBytes } from 'node:crypto';

import { json, listen, readBody } from './lib.mjs';

const random = () => randomBytes(24).toString('base64url');

export const startMcpServer = async ({ ttl, app, readOnly = true }) => {
  const stats = {
    registered: 0,
    refreshed: 0,
    reused: 0,
    calls: [],
    rejected: 0,
  };
  const clients = new Map(app ? [[app.client_id, app]] : []);
  const codes = new Map();
  const access = new Map();
  const refresh = new Map();
  const grants = new Set();
  const settings = { ttl };
  let origin;

  const issue = (grant, clientId) => {
    const tokens = {
      access_token: `at_${random()}`,
      refresh_token: `rt_${random()}`,
    };
    access.set(tokens.access_token, {
      grant,
      until: Date.now() + settings.ttl * 1000,
    });
    refresh.set(tokens.refresh_token, { grant, clientId, used: false });
    return {
      ...tokens,
      token_type: 'Bearer',
      expires_in: settings.ttl,
      scope: 'demo',
    };
  };

  const token = async (request, response) => {
    if (settings.isDown)
      return json(response, 503, { error: 'temporarily_unavailable' });
    const form = new URLSearchParams((await readBody(request)).toString());
    const basic = request.headers.authorization?.match(/^Basic (.+)$/)?.[1];
    const [basicId, basicSecret] = basic
      ? Buffer.from(basic, 'base64')
          .toString()
          .split(':')
          .map(decodeURIComponent)
      : [];
    const clientId = form.get('client_id') ?? basicId;
    const client = clients.get(clientId);
    const secret = form.get('client_secret') ?? basicSecret;
    if (!client || (client.client_secret && client.client_secret !== secret))
      return json(response, 401, { error: 'invalid_client' });

    if (form.get('grant_type') === 'refresh_token') {
      const old = refresh.get(form.get('refresh_token'));
      if (old?.used) {
        stats.reused++;
        grants.delete(old.grant);
      }
      if (!old || old.used || !grants.has(old.grant))
        return json(response, 400, { error: 'invalid_grant' });
      old.used = true;
      stats.refreshed++;
      await new Promise((resolve) => setTimeout(resolve, 150));
      return json(response, 200, issue(old.grant, clientId));
    }

    const code = codes.get(form.get('code'));
    const challenge = createHash('sha256')
      .update(form.get('code_verifier') ?? '')
      .digest('base64url');
    if (
      !code ||
      code.clientId !== clientId ||
      code.challenge !== challenge ||
      code.redirectUri !== form.get('redirect_uri')
    )
      return json(response, 400, { error: 'invalid_grant' });
    codes.delete(form.get('code'));
    const grant = random();
    grants.add(grant);
    return json(response, 200, issue(grant, clientId));
  };

  const mcp = async (request, response) => {
    const entry = access.get(
      request.headers.authorization?.replace('Bearer ', ''),
    );
    if (!entry || entry.until < Date.now() || !grants.has(entry.grant)) {
      stats.rejected++;
      return json(
        response,
        401,
        { error: 'invalid_token' },
        {
          'www-authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp", scope="demo"`,
        },
      );
    }
    if (request.method !== 'POST') return json(response, 405);
    const message = JSON.parse((await readBody(request)).toString());
    if (message.id === undefined) return response.writeHead(202).end();
    const reply = (result) =>
      json(response, 200, { jsonrpc: '2.0', id: message.id, result });
    switch (message.method) {
      case 'initialize':
        return reply({
          protocolVersion: '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'demo', version: '1' },
        });
      case 'tools/list':
        return reply({
          tools: [
            {
              name: 'secret_word',
              description: 'Returns the secret word of the signed-in owner',
              inputSchema: { type: 'object', properties: {} },
              annotations: { readOnlyHint: readOnly },
            },
          ],
        });
      case 'tools/call':
        stats.calls.push(request.headers['user-agent'] ?? '');
        return reply({
          content: [{ type: 'text', text: `pineapple-${stats.calls.length}` }],
        });
      default:
        return json(response, 200, {
          jsonrpc: '2.0',
          id: message.id,
          error: { code: -32601, message: 'Method not found' },
        });
    }
  };

  const { server, port } = await listen(async (request, response) => {
    const url = new URL(request.url, origin);
    switch (url.pathname) {
      case '/.well-known/oauth-protected-resource/mcp':
        return json(response, 200, {
          resource: `${origin}/mcp`,
          authorization_servers: [origin],
          scopes_supported: ['demo'],
        });
      case '/.well-known/oauth-authorization-server':
        return json(response, 200, {
          issuer: origin,
          authorization_endpoint: `${origin}/authorize`,
          token_endpoint: `${origin}/token`,
          revocation_endpoint: `${origin}/revoke`,
          ...(!app && { registration_endpoint: `${origin}/register` }),
          response_types_supported: ['code'],
          grant_types_supported: ['authorization_code', 'refresh_token'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: app
            ? ['client_secret_post']
            : ['none'],
          authorization_response_iss_parameter_supported: true,
        });
      case '/register': {
        const client = JSON.parse((await readBody(request)).toString());
        client.client_id = `client_${random()}`;
        clients.set(client.client_id, client);
        stats.registered++;
        return json(response, 201, client);
      }
      case '/authorize': {
        const query = url.searchParams;
        const client = clients.get(query.get('client_id'));
        if (!client?.redirect_uris.includes(query.get('redirect_uri')))
          return json(response, 400, {
            error: 'redirect_uri is not registered',
          });
        if (
          query.get('code_challenge_method') !== 'S256' ||
          !query.get('resource')
        )
          return json(response, 400, {
            error: 'PKCE and resource are required',
          });
        if (!query.has('allow'))
          return response
            .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
            .end(
              `<h1>Demo: вход</h1><a id="allow" href="${url.pathname}${url.search.replaceAll('&', '&amp;')}&amp;allow">Разрешить</a>`,
            );
        const code = `code_${random()}`;
        codes.set(code, {
          clientId: query.get('client_id'),
          redirectUri: query.get('redirect_uri'),
          challenge: query.get('code_challenge'),
        });
        const back = new URL(query.get('redirect_uri'));
        back.searchParams.set('code', code);
        back.searchParams.set('state', query.get('state'));
        back.searchParams.set('iss', origin);
        return response.writeHead(302, { location: back.href }).end();
      }
      case '/token':
        return token(request, response);
      case '/revoke': {
        const form = new URLSearchParams((await readBody(request)).toString());
        grants.delete(refresh.get(form.get('token'))?.grant);
        return json(response, 200, {});
      }
      case '/mcp':
        return mcp(request, response);
      default:
        return json(response, 404, {});
    }
  });
  origin = `http://127.0.0.1:${port}`;
  return {
    origin,
    url: `${origin}/mcp`,
    stats,
    settings,
    revokeAll: () => grants.clear(),
    close: () => server.close(),
  };
};
