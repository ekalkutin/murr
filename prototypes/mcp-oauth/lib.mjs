import { createServer } from 'node:http';

export const readBody = async (request) => {
  const parts = [];
  for await (const part of request) parts.push(part);
  return Buffer.concat(parts);
};

export const json = (response, status, body, headers = {}) =>
  response
    .writeHead(status, { 'content-type': 'application/json', ...headers })
    .end(body === undefined ? '' : JSON.stringify(body));

export const listen = async (handle, port = 0) => {
  const server = createServer((request, response) =>
    handle(request, response).catch((error) => {
      console.error(error);
      if (!response.headersSent) json(response, 500, { error: String(error) });
      else response.end();
    }),
  );
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return { server, port: server.address().port };
};
