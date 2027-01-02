import { once } from 'node:events';
import { Readable, Writable } from 'node:stream';

import {
  ndJsonStream,
  type Stream,
} from '@agentclientprotocol/sdk/experimental/v2';

import { ProcessGroup } from '../../../../shared/process-group.js';
import {
  OUTPUT_SEARCH_LENGTH,
  outputForLog,
  redact,
} from '../../../../shared/program-output.js';

type Ending = Readonly<{
  hasEnded: boolean;
  /** Как завершился адаптер, для текста ошибки. */
  outcome: string;
}>;

const STOP_TIMEOUT_MS = 5_000;
/** С запасом: по нему outputForLog() узнаёт, что начало отрезано. */
const OUTPUT_TAIL_LENGTH = 2 * OUTPUT_SEARCH_LENGTH;

/**
 * Процесс ACP-адаптера. Он сам запускает CLI, поэтому работает в своей группе:
 * если зависнет, CLI завершится вместе с ним.
 */
export class AdapterProcess {
  public readonly stream: Stream;
  private readonly group: ProcessGroup;
  private readonly exited: Promise<string>;
  private errorOutput = '';
  private stopping?: Promise<Ending>;

  constructor(
    path: string,
    environment: NodeJS.ProcessEnv,
    private readonly stopTimeoutMs = STOP_TIMEOUT_MS,
  ) {
    this.group = new ProcessGroup(process.execPath, [path], environment);
    const { leader } = this.group;
    this.exited = once(leader, 'exit').then(
      ([code, signal]) =>
        signal ? `killed by ${signal}` : `exited with code ${code}`,
      (error: unknown) => `did not start, ${redact(String(error))}`,
    );
    leader.stderr.on('data', (chunk: Buffer) => {
      this.errorOutput = `${this.errorOutput}${chunk.toString()}`.slice(
        -OUTPUT_TAIL_LENGTH,
      );
    });
    this.stream = ndJsonStream(
      Writable.toWeb(leader.stdin),
      Readable.toWeb(leader.stdout),
    );
  }

  /** Адаптер пишет сюда и обычный лог, поэтому это не причина сбоя. */
  public lastOutput(): string {
    return outputForLog(this.errorOutput);
  }

  /** Можно вызвать повторно. */
  public stop(): Promise<Ending> {
    this.stopping ??= this.stopGroup();
    return this.stopping;
  }

  /** Не даёт процессам времени закончить самим. */
  public kill(): void {
    this.group.kill();
  }

  private async stopGroup(): Promise<Ending> {
    this.group.leader.stdin.destroy();

    try {
      const hasEnded =
        (await this.group.hasEnded(this.stopTimeoutMs)) ||
        (await this.group.stop());
      return {
        hasEnded,
        outcome: hasEnded ? await this.exited : 'did not stop',
      };
    } finally {
      this.group.release();
    }
  }
}
