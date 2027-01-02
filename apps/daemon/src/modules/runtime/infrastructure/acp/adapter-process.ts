import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { once } from 'node:events';
import { Readable, Writable } from 'node:stream';

import {
  ndJsonStream,
  type Stream,
} from '@agentclientprotocol/sdk/experimental/v2';

const STOP_TIMEOUT_MS = 5_000;
const OUTPUT_TAIL_LENGTH = 2_000;

/** Процесс ACP-адаптера. Адаптер сам запускает CLI и завершает его за собой. */
export class AdapterProcess {
  public readonly stream: Stream;
  private readonly child: ChildProcessByStdio<Writable, Readable, Readable>;
  private readonly exited: Promise<unknown>;
  private errorOutput = '';

  constructor(path: string, environment: NodeJS.ProcessEnv) {
    this.child = spawn(process.execPath, [path], {
      env: environment,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.exited = once(this.child, 'exit').catch((error: unknown) => {
      this.errorOutput += String(error);
    });
    this.child.stderr.on('data', (chunk: Buffer) => {
      this.errorOutput = `${this.errorOutput}${chunk.toString()}`.slice(
        -OUTPUT_TAIL_LENGTH,
      );
    });
    this.stream = ndJsonStream(
      Writable.toWeb(this.child.stdin),
      Readable.toWeb(this.child.stdout),
    );
  }

  public lastErrors(): string {
    return this.errorOutput.trim();
  }

  public async stop(): Promise<void> {
    this.child.stdin.destroy();
    const killTimer = setTimeout(
      () => this.child.kill('SIGKILL'),
      STOP_TIMEOUT_MS,
    );
    await this.exited;
    clearTimeout(killTimer);
  }
}
