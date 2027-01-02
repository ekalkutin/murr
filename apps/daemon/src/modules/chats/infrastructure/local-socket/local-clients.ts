import { once } from 'node:events';
import { chmod, rm } from 'node:fs/promises';
import { createServer, type Server, type Socket } from 'node:net';
import { createInterface } from 'node:readline';

import { Injectable, Logger } from '@nestjs/common';
import { finalize, fromEvent, map, takeUntil } from 'rxjs';

import { Chats } from '../../application/chats.js';

const OWNER_ONLY = 0o600;
/** Клиент, который не читает, занял бы всю память. */
const UNREAD_LIMIT_BYTES = 64 * 1024 * 1024;

/**
 * Клиенты на этом же компьютере, для тестов и проверки вживую. Работает через
 * файл сокета, а не порт, и только если путь к нему задан. Каждая строка — одна
 * команда или событие в JSON.
 */
@Injectable()
export class LocalClients {
  private readonly logger = new Logger('Chats');
  private readonly sockets = new Set<Socket>();
  private server: Server | null = null;

  constructor(private readonly chats: Chats) {}

  /** Вызывайте под `DaemonLock`: файл прежнего запуска удаляется. */
  public async start(path = process.env.MURR_CHATS_SOCKET): Promise<void> {
    if (!path) return;

    await rm(path, { force: true });
    this.server = createServer((socket) => this.accept(socket));
    this.server.listen(path);
    await once(this.server, 'listening');
    await chmod(path, OWNER_ONLY);
    this.logger.warn(`Local clients may use chats through ${path}`);
  }

  public async stop(): Promise<void> {
    if (!this.server) return;
    for (const socket of this.sockets) socket.destroy();
    await new Promise((resolve) => this.server?.close(resolve));
    this.server = null;
  }

  private accept(socket: Socket): void {
    this.sockets.add(socket);
    socket.on('error', () => socket.destroy());
    socket.once('close', () => this.sockets.delete(socket));

    const lines = createInterface(socket);
    // Ошибку сокета readline повторяет, и без обработчика она уронила бы daemon.
    lines.on('error', () => socket.destroy());
    const commands = fromEvent(lines, 'line').pipe(
      map((line) => JSON.parse(String(line)) as unknown),
      takeUntil(fromEvent(socket, 'close')),
    );
    try {
      this.chats
        .connect(commands)
        .pipe(finalize(() => socket.end()))
        .subscribe({
          next: (event) => {
            socket.write(`${JSON.stringify(event)}\n`);
            if (socket.writableLength > UNREAD_LIMIT_BYTES) socket.destroy();
          },
          error: () => socket.destroy(),
        });
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.message : error);
      socket.destroy();
    }
  }
}
