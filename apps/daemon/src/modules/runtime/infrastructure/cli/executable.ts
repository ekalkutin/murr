import { once } from 'node:events';
import type { Readable } from 'node:stream';
import { setTimeout as wait } from 'node:timers/promises';

import { ProcessGroup } from '../../../../shared/process-group.js';
import { outputForLog, redact } from '../../../../shared/program-output.js';

const TIMEOUT_MS = 15_000;
/** CLI весят сотни мегабайт, а сеть бывает медленной. */
const COMPLETION_TIMEOUT_MS = 15 * 60_000;
/** Вывод может держать открытым фоновый процесс, поэтому ждём недолго. */
const OUTPUT_TIMEOUT_MS = 250;
/** С ключом CLI тратил бы деньги с API, а не подписку. */
const API_KEY_VARIABLES = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'CODEX_API_KEY',
  'OPENAI_API_KEY',
];

/** С ним агент сам подключился бы к своим чатам и одобрил свои запросы. */
const PRIVATE_VARIABLES = ['MURR_CHATS_SOCKET'];
const HIDDEN_VARIABLES = [...API_KEY_VARIABLES, ...PRIVATE_VARIABLES];

type Output = Readonly<{ stdout: string; stderr: string }>;

type Result = Output & Readonly<{ code: number | null }>;

type CompleteOptions = Readonly<{
  /** Программа прочитает это из stdin. */
  input?: string;
  /** Добавляется к обычному окружению. */
  environment?: NodeJS.ProcessEnv;
  signal?: AbortSignal;
}>;

type ExecuteOptions = CompleteOptions & Readonly<{ timeoutMs: number }>;

export class Executable {
  constructor(
    public readonly path: string,
    /** Нужен и самой программе: CLI из npm ищет в нём Node. */
    private readonly searchPath: string,
    private readonly timeoutMs = TIMEOUT_MS,
  ) {}

  /** Код выхода не проверяет: им CLI сообщают и о том, что входа нет. */
  public async run(...args: string[]): Promise<Output> {
    const result = await this.execute(args, { timeoutMs: this.timeoutMs });
    if (result.code === null) throw this.failure(args, result);

    return result;
  }

  /** Даёт время на долгую работу. Бросает ошибку, если программа не справилась. */
  public async complete(
    args: string[],
    options: CompleteOptions = {},
  ): Promise<void> {
    const result = await this.execute(args, {
      timeoutMs: COMPLETION_TIMEOUT_MS,
      ...options,
    });
    if (result.code !== 0) throw this.failure(args, result);
  }

  /** Окружение самой программы и тех, кто её запускает. */
  public environment(): NodeJS.ProcessEnv {
    const environment = { ...process.env, PATH: this.searchPath };

    return Object.fromEntries(
      Object.entries(environment).filter(
        ([name]) => !HIDDEN_VARIABLES.includes(name),
      ),
    );
  }

  private async execute(
    args: string[],
    { input = '', environment, signal, timeoutMs }: ExecuteOptions,
  ): Promise<Result> {
    signal?.throwIfAborted();

    const group = new ProcessGroup(this.path, args, {
      ...this.environment(),
      ...environment,
    });
    const { stdin, stdout, stderr } = group.leader;
    const output = { stdout: collect(stdout), stderr: collect(stderr) };
    const closed = once(group.leader, 'close').catch(() => {});
    // Если программа не дочитает stdin, об этом скажет код выхода.
    stdin.on('error', () => {});
    stdin.end(input);

    const timeout = AbortSignal.timeout(timeoutMs);
    try {
      const [code] = await once(group.leader, 'exit', {
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      await Promise.race([closed, wait(OUTPUT_TIMEOUT_MS)]);
      return { code, stdout: output.stdout(), stderr: output.stderr() };
    } catch (error) {
      await group.stop();
      signal?.throwIfAborted();
      if (!timeout.aborted) throw new Error(redact((error as Error).message));
      throw new Error(
        `${redact(this.path)} did not finish in ${timeoutMs / 1000} s`,
      );
    } finally {
      group.release();
      stdout.destroy();
      stderr.destroy();
    }
  }

  private failure(args: string[], { code, stderr }: Result): Error {
    const outcome = code === null ? 'was killed' : `exited with code ${code}`;
    return new Error(
      `${redact([this.path, ...args].join(' '))} ${outcome}. ${outputForLog(stderr)}`.trim(),
    );
  }
}

/** Возвращает функцию, которая отдаёт всё, что уже прочитано. */
const collect = (stream: Readable): (() => string) => {
  const chunks: Buffer[] = [];
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));
  return () => Buffer.concat(chunks).toString();
};
