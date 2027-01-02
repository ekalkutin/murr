import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const TIMEOUT_MS = 15_000;
/** CLI весят сотни мегабайт, а сеть бывает медленной. */
const COMPLETION_TIMEOUT_MS = 15 * 60_000;
/** С ключом CLI тратил бы деньги с API, а не подписку. */
const API_KEY_VARIABLES = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'CODEX_API_KEY',
  'OPENAI_API_KEY',
];

type Output = Readonly<{ stdout: string; stderr: string }>;

type CompleteOptions = Readonly<{
  /** Программа прочитает это из stdin. */
  input?: string;
  /** Добавляется к обычному окружению. */
  environment?: NodeJS.ProcessEnv;
}>;

export class Executable {
  constructor(
    public readonly path: string,
    /** Нужен и самой программе: CLI из npm ищет в нём Node. */
    private readonly searchPath: string,
  ) {}

  /** Код выхода не проверяет: им CLI сообщают и о том, что входа нет. */
  public async run(...args: string[]): Promise<Output> {
    try {
      return await execFileAsync(this.path, args, {
        env: this.environment(),
        timeout: TIMEOUT_MS,
      });
    } catch (error) {
      if (isExit(error)) return error;
      throw error;
    }
  }

  /** Даёт время на долгую работу. Бросает ошибку, если программа не справилась. */
  public async complete(
    args: string[],
    { input = '', environment }: CompleteOptions = {},
  ): Promise<void> {
    const running = execFileAsync(this.path, args, {
      env: { ...this.environment(), ...environment },
      timeout: COMPLETION_TIMEOUT_MS,
      maxBuffer: Infinity,
    });
    // Если программа не дочитает stdin, об этом скажет код выхода.
    running.child.stdin?.on('error', () => {});
    running.child.stdin?.end(input);

    await running;
  }

  /** Окружение самой программы и тех, кто её запускает. */
  public environment(): NodeJS.ProcessEnv {
    const environment = { ...process.env, PATH: this.searchPath };

    return Object.fromEntries(
      Object.entries(environment).filter(
        ([name]) => !API_KEY_VARIABLES.includes(name),
      ),
    );
  }
}

const isExit = (error: unknown): error is Error & Output =>
  error instanceof Error && 'code' in error && typeof error.code === 'number';
