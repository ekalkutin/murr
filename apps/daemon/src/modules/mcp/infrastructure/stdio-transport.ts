import {
  ReadBuffer,
  serializeMessage,
  type JSONRPCMessage,
  type Transport,
} from '@modelcontextprotocol/client';

import { ProcessGroup } from '../../../shared/process-group.js';
import { OUTPUT_SEARCH_LENGTH } from '../../../shared/program-output.js';

/**
 * Разговор с программой через stdin и stdout. Свой, потому что завершать нужно
 * и тех, кого она запустила: `npx` сервером сам не становится.
 */
export class StdioTransport implements Transport {
  public onclose?: () => void;
  public onerror?: (error: Error) => void;
  public onmessage?: (message: JSONRPCMessage) => void;
  private group: ProcessGroup | null = null;
  private stderr = '';

  constructor(
    private readonly program: Readonly<{
      path: string;
      args: string[];
      environment: NodeJS.ProcessEnv;
    }>,
  ) {}

  /** Что программа писала об ошибках. */
  public get errors(): string {
    return this.stderr;
  }

  public async start(): Promise<void> {
    const { path, args, environment } = this.program;
    this.group = new ProcessGroup(path, args, environment);
    const { leader } = this.group;
    const messages = new ReadBuffer();

    leader.stdout.on('data', (chunk: Buffer) => {
      try {
        messages.append(chunk);
        for (;;) {
          const message = messages.readMessage();
          if (!message) break;
          this.onmessage?.(message);
        }
      } catch (error) {
        this.onerror?.(error as Error);
      }
    });
    leader.stderr.on('data', (chunk: Buffer) => {
      this.stderr = (this.stderr + chunk).slice(-OUTPUT_SEARCH_LENGTH);
    });
    // О том, что писать некому, скажет завершение программы.
    leader.stdin.on('error', () => {});
    leader.on('close', () => this.onclose?.());
    await new Promise((resolve, reject) => {
      leader.once('spawn', resolve);
      leader.once('error', reject);
    });
  }

  public async send(message: JSONRPCMessage): Promise<void> {
    this.group?.leader.stdin.write(serializeMessage(message));
  }

  public async close(): Promise<void> {
    await this.group?.stop();
  }
}
