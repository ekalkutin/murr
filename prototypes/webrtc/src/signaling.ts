import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';

import { WebSocketServer, type WebSocket } from 'ws';

import type { RoutedSignal, Signal } from './protocol.ts';

const port = Number(process.env.PORT ?? 8787);
const daemons = new Map<string, WebSocket>();
const clients = new Map<string, WebSocket>();

const pages: Record<string, string> = {
  '/': 'index.html',
  '/client.ts': 'client.ts',
  '/protocol.ts': 'protocol.ts',
};

const http = createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const file = pages[pathname];
  if (!file) return response.writeHead(404).end();

  const source = await readFile(new URL(file, import.meta.url), 'utf8');
  const script = file.endsWith('.ts');
  response.setHeader('Content-Type', script ? 'text/javascript' : 'text/html');
  response.end(script ? stripTypeScriptTypes(source) : source);
});

new WebSocketServer({ server: http }).on('connection', (socket, request) => {
  const { searchParams } = new URL(request.url ?? '/', 'http://localhost');
  const daemonId = searchParams.get('daemon') ?? '';

  if (searchParams.get('role') === 'daemon') {
    daemons.set(daemonId, socket);
    socket.on('message', (data) => {
      const { clientId, signal }: RoutedSignal = JSON.parse(data.toString());
      clients.get(clientId)?.send(JSON.stringify(signal));
    });
    socket.on('close', () => {
      if (daemons.get(daemonId) === socket) daemons.delete(daemonId);
    });
    return;
  }

  const clientId = randomUUID();
  clients.set(clientId, socket);
  socket.on('message', (data) => {
    const signal: Signal = JSON.parse(data.toString());
    const routed: RoutedSignal = { clientId, signal };
    daemons.get(daemonId)?.send(JSON.stringify(routed));
  });
  socket.on('close', () => clients.delete(clientId));
});

http.listen(port, () => console.log(`signaling on ${port}`));
