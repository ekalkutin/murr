import type { Root } from 'hast';

import type { MarkdownWorkerMessage } from './markdown-worker';

/** An honest text takes far less even on a slow phone. */
const TIME_LIMIT_MS = 1500;
const MAX_REMEMBERED = 200;

type WorkerLike = Pick<Worker, 'postMessage' | 'terminate'> & {
  onmessage: ((event: MessageEvent<MarkdownWorkerMessage>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
};

type Job = { markdown: string; finish: (tree: Root | null) => void };

/**
 * Parses in a worker, one text after another. A text that takes too long stops
 * the worker instead of the page, and the next one gets a new worker.
 */
export class MarkdownParser {
  private readonly createWorker: () => WorkerLike;
  private worker: WorkerLike | null = null;
  private isReady = false;
  private running: Job | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly queue: Job[] = [];
  private readonly trees = new Map<string, Root | null>();

  constructor(createWorker: () => WorkerLike) {
    this.createWorker = createWorker;
  }

  /** `undefined` if the text has not been parsed, `null` if it cannot be. */
  public find(markdown: string): Root | null | undefined {
    return this.trees.get(markdown);
  }

  /** Returns a function that takes the text back if its turn has not come. */
  public parse(
    markdown: string,
    onParsed: (tree: Root | null) => void,
  ): () => void {
    const job: Job = { markdown, finish: onParsed };
    this.queue.push(job);
    this.next();
    return () => {
      const index = this.queue.indexOf(job);
      if (index !== -1) this.queue.splice(index, 1);
    };
  }

  private next(): void {
    if (this.running || !this.queue.length) return;
    this.worker ??= this.start();
    // The time of the download does not count.
    if (!this.isReady) return;
    this.running = this.queue.shift()!;
    this.timer = setTimeout(() => this.restart(), TIME_LIMIT_MS);
    this.worker.postMessage(this.running.markdown);
  }

  private start(): WorkerLike {
    const worker = this.createWorker();
    worker.onmessage = ({ data }) => {
      if (data.isReady) {
        this.isReady = true;
        this.next();
      } else this.finish(data.tree);
    };
    // Also when the worker cannot be downloaded: the texts stay plain.
    worker.onerror = () => this.restart();
    return worker;
  }

  private restart(): void {
    this.worker?.terminate();
    this.worker = null;
    this.isReady = false;
    this.running ??= this.queue.shift() ?? null;
    this.finish(null);
  }

  private finish(tree: Root | null): void {
    clearTimeout(this.timer);
    const job = this.running;
    this.running = null;
    if (job) {
      this.remember(job.markdown, tree);
      job.finish(tree);
    }
    this.next();
  }

  private remember(markdown: string, tree: Root | null): void {
    this.trees.set(markdown, tree);
    const [oldest] = this.trees.keys();
    if (this.trees.size > MAX_REMEMBERED && oldest !== undefined)
      this.trees.delete(oldest);
  }
}
