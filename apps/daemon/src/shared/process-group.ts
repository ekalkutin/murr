import {
  execFile,
  spawn,
  type ChildProcess,
  type ChildProcessByStdio,
} from 'node:child_process';
import type { Socket } from 'node:net';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const TERMINATION_TIMEOUT_MS = 2_000;
const CHECK_INTERVAL_MS = 50;
/** `read` ждёт, пока Murr жив: с его смертью закрывается stdin. */
const GUARD_SCRIPT =
  'read -r _; kill -TERM -"$1" && sleep 2 && kill -KILL -"$1"';

/**
 * Программа и все, кого она запустила: завершаются они вместе. Группу
 * переживает только тот, кто сам из неё вышел.
 */
export class ProcessGroup {
  public readonly leader: ChildProcessByStdio<Writable, Readable, Readable>;
  private readonly guard: ChildProcess | null;

  constructor(command: string, args: string[], environment: NodeJS.ProcessEnv) {
    this.leader = spawn(command, args, {
      env: environment,
      detached: !isWindows(),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.guard = this.startGuard();
    this.leader.once('exit', () => {
      if (!this.isRunning()) this.release();
    });
  }

  /** Просит завершиться и, если не помогло, убивает. Ждёт недолго. */
  public async stop(): Promise<boolean> {
    if (isWindows()) await this.killWindowsTree();
    else {
      this.signal('SIGTERM');
      if (!(await this.hasEnded(TERMINATION_TIMEOUT_MS)))
        this.signal('SIGKILL');
    }
    const hasEnded = await this.hasEnded(TERMINATION_TIMEOUT_MS);
    this.release();
    return hasEnded;
  }

  /** Убивает сразу и не ждёт. */
  public kill(): void {
    if (isWindows()) void this.killWindowsTree();
    else this.signal('SIGKILL');
  }

  public async hasEnded(timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (this.isRunning()) {
      if (Date.now() >= deadline) return false;
      await wait(CHECK_INTERVAL_MS);
    }
    return true;
  }

  /** Оставшиеся процессы больше не завершатся вместе с Murr. */
  public release(): void {
    this.guard?.kill('SIGKILL');
  }

  /**
   * Сигнал от терминала или `kill -9` получает только сам Murr, а группа
   * осталась бы работать. Поэтому её завершает отдельный процесс.
   */
  private startGuard(): ChildProcess | null {
    const { pid } = this.leader;
    if (isWindows() || !pid) return null;

    const guard = spawn('/bin/sh', ['-c', GUARD_SCRIPT, 'sh', String(pid)], {
      detached: true,
      stdio: ['pipe', 'ignore', 'ignore'],
    });
    guard.on('error', () => {});
    guard.stdin.on('error', () => {});
    guard.unref();
    // Это сокет, хотя по типам — просто поток.
    (guard.stdin as Socket).unref();
    return guard;
  }

  private isRunning(): boolean {
    if (!isWindows()) return this.signal(0);

    const { pid, exitCode, signalCode } = this.leader;
    return pid !== undefined && exitCode === null && signalCode === null;
  }

  /** Возвращает `false`, если в группе никого не осталось. */
  private signal(signal: NodeJS.Signals | 0): boolean {
    const { pid } = this.leader;
    if (!pid) return false;

    try {
      return process.kill(-pid, signal);
    } catch {
      return false;
    }
  }

  /** В Windows нет групп. `taskkill` находит потомков, пока жива программа. */
  private async killWindowsTree(): Promise<void> {
    const { pid } = this.leader;
    if (!pid || !this.isRunning()) return;

    const taskkill = join(
      process.env.SystemRoot ?? 'C:\\Windows',
      'System32',
      'taskkill.exe',
    );
    await execFileAsync(taskkill, ['/pid', String(pid), '/T', '/F'], {
      timeout: TERMINATION_TIMEOUT_MS,
      windowsHide: true,
    }).catch(() => this.leader.kill('SIGKILL'));
  }
}

const isWindows = (): boolean => process.platform === 'win32';
