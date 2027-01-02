import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { once } from 'node:events';
import { Readable, Writable } from 'node:stream';
import { setTimeout as wait } from 'node:timers/promises';

import {
  ndJsonStream,
  type Stream,
} from '@agentclientprotocol/sdk/experimental/v2';

const STOP_TIMEOUT_MS = 5_000;
const TERMINATION_TIMEOUT_MS = 2_000;
const CHECK_INTERVAL_MS = 50;
const OUTPUT_TAIL_LENGTH = 2_000;

/**
 * Процесс ACP-адаптера. Он сам запускает CLI, поэтому работает в своей группе:
 * если зависнет, CLI завершится вместе с ним.
 */
export class AdapterProcess {
  public readonly stream: Stream;
  private readonly child: ChildProcessByStdio<Writable, Readable, Readable>;
  private readonly exited: Promise<string>;
  private errorOutput = '';
  private stopping?: Promise<string>;

  constructor(
    path: string,
    environment: NodeJS.ProcessEnv,
    private readonly stopTimeoutMs = STOP_TIMEOUT_MS,
  ) {
    this.child = spawn(process.execPath, [path], {
      env: environment,
      detached: true,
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
  public stop(): Promise<string> {
    this.stopping ??= this.stopGroup();
    return this.stopping;
  }

  private async stopGroup(): Promise<string> {
    this.child.stdin.destroy();

    if (!(await this.hasGroupExited(this.stopTimeoutMs))) {
      this.signalGroup('SIGTERM');
      if (!(await this.hasGroupExited(TERMINATION_TIMEOUT_MS)))
        this.signalGroup('SIGKILL');
    }
    return this.exited;
  }

  private async hasGroupExited(timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (this.signalGroup(0)) {
      if (Date.now() >= deadline) return false;
      await wait(CHECK_INTERVAL_MS);
    }
    return true;
  }

  /** Возвращает `false`, если в группе никого не осталось. */
  private signalGroup(signal: NodeJS.Signals | 0): boolean {
    const { pid } = this.child;
    if (!pid) return false;

    try {
      return process.kill(-pid, signal);
    } catch {
      return false;
    }
  }
}
