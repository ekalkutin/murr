import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { UdpPort } from '../../application/ports/index.js';

/** Читает файл каждый раз: команда меняет его, пока работает служба. */
export class UdpPortImpl extends UdpPort {
  private readonly path: string;

  constructor(private readonly directory: string) {
    super();
    this.path = join(directory, 'udp-port');
  }

  public override get(): number | null {
    try {
      const port = Number(readFileSync(this.path, 'utf8'));
      return Number.isInteger(port) && port > 0 && port <= 65_535 ? port : null;
    } catch {
      return null;
    }
  }

  public override set(port: number | null): void {
    if (port === null) return rmSync(this.path, { force: true });
    mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    writeFileSync(this.path, `${port}\n`);
  }

  public override async isFree(port: number): Promise<boolean> {
    const socket = createSocket('udp4');
    try {
      socket.bind(port);
      await once(socket, 'listening');
      return true;
    } catch {
      return false;
    } finally {
      socket.close();
    }
  }
}
