import { createSocket } from 'node:dgram';
import { readFileSync } from 'node:fs';
import { createServer, request, type IncomingMessage } from 'node:http';
import { connect } from 'node:net';
import { parseArgs } from 'node:util';

import { intercept } from './intercept.ts';

/**
 * What is out there: two STUN servers and the site. The real server of Murr is
 * outside of these networks, behind a file socket.
 */
const { values } = parseArgs({
  options: {
    role: { type: 'string' },
    socket: { type: 'string' },
    page: { type: 'string' },
    intercept: { type: 'boolean', default: false },
    /** The second server answers later than the first one. */
    slow: { type: 'boolean', default: false },
  },
});

const SLOW_MS = 600;

const NAMES: Record<string, string> = {
  'one.stun.test': '198.51.100.1',
  'two.stun.test': '203.0.113.1',
};

/** Knows only the STUN servers. */
const serveDns = (host: string) => {
  const socket = createSocket('udp4');
  socket.on('message', (query, { address, port }) => {
    const labels: string[] = [];
    let offset = 12;
    for (let length = query[offset]!; length; length = query[offset]!) {
      labels.push(query.toString('latin1', offset + 1, offset + 1 + length));
      offset += 1 + length;
    }
    const found = NAMES[labels.join('.').toLowerCase()];
    const header = Buffer.from(query.subarray(0, 12));
    header.writeUInt16BE(found ? 0x8180 : 0x8183, 2);
    header.writeUInt16BE(found ? 1 : 0, 6);
    header.fill(0, 8);
    const answer = found
      ? [
          0xc0,
          12,
          0,
          1,
          0,
          1,
          0,
          0,
          0,
          60,
          0,
          4,
          ...found.split('.').map(Number),
        ]
      : [];
    socket.send(
      Buffer.concat([
        header,
        query.subarray(12, offset + 5),
        Buffer.from(answer),
      ]),
      port,
      address,
    );
  });
  socket.bind(53, host);
};

const serveStun = () => {
  serveDns('203.0.113.1');
  // DNS that never answers.
  createSocket('udp4').bind(53, '198.51.100.1');
  for (const host of ['198.51.100.1', '203.0.113.1']) {
    const delayMs = values.slow && host === '203.0.113.1' ? SLOW_MS : 0;
    const socket = createSocket('udp4');
    socket.on('message', (message, { address, port }) => {
      if (message.length < 20 || message.readUInt16BE(0) !== 1) return;
      const reply = Buffer.alloc(32);
      reply.writeUInt16BE(0x0101, 0);
      reply.writeUInt16BE(12, 2);
      message.copy(reply, 4, 4, 20);
      reply.writeUInt16BE(0x0020, 20);
      reply.writeUInt16BE(8, 22);
      reply[25] = 1;
      reply.writeUInt16BE(port ^ 0x2112, 26);
      const own = address.split('.').map(Number);
      [0x21, 0x12, 0xa4, 0x42].forEach(
        (byte, index) => (reply[28 + index] = own[index]! ^ byte),
      );
      setTimeout(() => socket.send(reply, port, address), delayMs);
    });
    socket.bind(3478, host);
  }
};

const readBody = async (message: IncomingMessage): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  for await (const chunk of message) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

const serveSite = (socketPath: string, page: string) => {
  const ask = (incoming: IncomingMessage, body: Buffer) =>
    new Promise<{ message: IncomingMessage; body: Buffer }>(
      (resolve, reject) => {
        const { 'transfer-encoding': _, ...headers } = incoming.headers;
        request(
          {
            socketPath,
            method: incoming.method,
            path: incoming.url,
            headers: { ...headers, 'content-length': body.length },
          },
          async (message) =>
            resolve({ message, body: await readBody(message) }),
        )
          .on('error', reject)
          .end(body);
      },
    );

  const site = createServer(async (incoming, outgoing) => {
    if (incoming.url === '/page.js')
      return outgoing
        .setHeader('Content-Type', 'text/javascript')
        .end(readFileSync(page));
    if (!incoming.url!.startsWith('/api'))
      return outgoing
        .setHeader('Content-Type', 'text/html')
        .end('<!doctype html><script type="module" src="/page.js"></script>');

    const body = await readBody(incoming);
    const isOffer = values.intercept && incoming.url!.endsWith('/links');
    const answer = isOffer
      ? await intercept(body, (changed) => ask(incoming, changed))
      : await ask(incoming, body);
    outgoing.writeHead(answer.message.statusCode!, {
      ...answer.message.headers,
      'content-length': answer.body.length,
    });
    outgoing.end(answer.body);
  });
  // The daemon keeps a WebSocket open.
  site.on('upgrade', (incoming, socket, head) => {
    const upstream = connect(socketPath);
    const headers = Object.entries(incoming.headers)
      .map(([name, value]) => `${name}: ${value}`)
      .join('\r\n');
    upstream.write(`GET ${incoming.url} HTTP/1.1\r\n${headers}\r\n\r\n`);
    upstream.write(head);
    upstream.pipe(socket).pipe(upstream);
    for (const side of [upstream, socket])
      side.on('error', () => [upstream, socket].map((one) => one.destroy()));
  });
  site.listen(8080, '0.0.0.0');
};

if (values.role === 'stun') serveStun();
else serveSite(values.socket!, values.page!);
