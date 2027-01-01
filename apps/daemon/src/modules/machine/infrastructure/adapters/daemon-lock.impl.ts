import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { rm } from 'node:fs/promises';
import { connect, createServer, type Server } from 'node:net';
import { join } from 'node:path';

import { DaemonAlreadyRunning } from '../../application/exceptions/index.js';
import { DaemonLock } from '../../application/ports/index.js';

/** Daemon слушает локальный сокет: пока он жив, второй запуск получает ответ. */
export class DaemonLockImpl extends DaemonLock {
  private readonly address: string;
  private server?: Server;

  constructor(directory: string) {
    super();
    this.address = socketAddress(directory);
  }

  public override async acquire(): Promise<void> {
    if (await this.isHeld()) throw new DaemonAlreadyRunning();

    // После сбоя файл сокета остаётся, хотя его никто не слушает.
    await rm(this.address, { force: true });
    await this.listen();
  }

  public override async release(): Promise<void> {
    if (!this.server?.listening) return;

    const closed = once(this.server, 'close');
    this.server.close();
    await closed;
  }

  private async isHeld(): Promise<boolean> {
    const socket = connect(this.address);
    try {
      await once(socket, 'connect');
      return true;
    } catch (error) {
      if (isNobodyListening(error)) return false;
      throw error;
    } finally {
      socket.destroy();
    }
  }

  private async listen(): Promise<void> {
    const server = createServer((socket) => socket.destroy());
    server.listen(this.address);
    try {
      await once(server, 'listening');
    } catch (error) {
      if (hasCode(error, 'EADDRINUSE')) throw new DaemonAlreadyRunning();
      throw error;
    }
    this.server = server;
  }
}

/** В Windows вместо файла сокета — именованный канал, он исчезает сам. */
const socketAddress = (directory: string): string => {
  if (process.platform !== 'win32') return join(directory, 'daemon.sock');

  const id = createHash('sha256').update(directory).digest('hex').slice(0, 16);
  return `\\\\.\\pipe\\murr-${id}`;
};

const isNobodyListening = (error: unknown) =>
  hasCode(error, 'ENOENT') || hasCode(error, 'ECONNREFUSED');

const hasCode = (error: unknown, code: string) =>
  error instanceof Error && 'code' in error && error.code === code;
