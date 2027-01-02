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
  private readonly exited: Promise<string>;
  private errorOutput = '';

  constructor(path: string, environment: NodeJS.ProcessEnv) {
    this.child = spawn(process.execPath, [path], {
      env: environment,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.exited = once(this.child, 'exit').then(
      ([code, signal]) =>
        signal ? `killed by ${signal}` : `exited with code ${code}`,
      (error: unknown) => `did not start, ${error}`,
    );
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

  /** Адаптер пишет сюда и обычный лог, поэтому это не причина сбоя. */
  public lastOutput(): string {
    return this.errorOutput.trim();
  }

  /** Возвращает, как завершился процесс. Можно вызвать повторно. */
  public async stop(): Promise<string> {
    this.child.stdin.destroy();
    const killTimer = setTimeout(
      () => this.child.kill('SIGKILL'),
      STOP_TIMEOUT_MS,
    );
    const outcome = await this.exited;
    clearTimeout(killTimer);
    return outcome;
  }
}
