import { LinkCloseReason } from '@murr/contracts/daemon/links';

import type { MessageStream } from '../message-stream.ts';

import {
  LinkFailed,
  LinkProblem,
  type LinkFailure,
  type PlainProblem,
} from './link-failure.ts';

export const LinkStatus = {
  Connecting: 'connecting',
  Online: 'online',
  /** It has been online, the first attempts to get back go on. */
  Reconnecting: 'reconnecting',
  /** Attempts go on here too, only more seldom. */
  Offline: 'offline',
} as const;
export type LinkStatus = (typeof LinkStatus)[keyof typeof LinkStatus];

export type LinkState =
  | { status: Exclude<LinkStatus, typeof LinkStatus.Offline> }
  | { status: typeof LinkStatus.Offline; failure: LinkFailure };

type Handlers = Readonly<{
  onState: (state: LinkState) => void;
  /** A new stream, already verified. The previous one is closed. */
  onStream: (stream: MessageStream) => void;
  onMessage: (message: unknown) => void;
}>;

const ALIVE_LIMIT_MS = 2_500;
/** One failed attempt says little: NAT often lets only the next one through. */
const ATTEMPTS_BEFORE_OFFLINE = 2;
const FIRST_DELAY_MS = 500;
const MAX_DELAY_MS = 15_000;
const MACHINE_CHECK_MS = 5_000;
const RARE_DELAY_MS = 60_000;

/** These do not pass by themselves, so the user has to know at once. */
const LASTING: ReadonlySet<LinkProblem> = new Set([
  LinkProblem.SignedOut,
  LinkProblem.MachineNotFound,
  LinkProblem.MachineOutdated,
  LinkProblem.ClientOutdated,
  LinkProblem.MachineUnable,
  LinkProblem.MachineUdpPortBusy,
  LinkProblem.MachineNotVerified,
  LinkProblem.DeviceRefused,
  LinkProblem.BrowserUnsupported,
  LinkProblem.BrowserOutdated,
]);

export const retryDelayMs = (
  { problem }: LinkFailure,
  attempt: number,
): number => {
  if (LASTING.has(problem)) return RARE_DELAY_MS;
  if (problem === LinkProblem.MachineOffline) return MACHINE_CHECK_MS;
  const limit = Math.min(FIRST_DELAY_MS * 2 ** (attempt - 1), MAX_DELAY_MS);
  return limit * (0.5 + Math.random() / 2);
};

/** Keeps one machine connected and connects again after every break. */
export class MachineLink {
  private stream: MessageStream | null = null;
  private attempt: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private state: LinkState = { status: LinkStatus.Connecting };
  private isStopped = true;

  private readonly dial: (signal: AbortSignal) => Promise<MessageStream>;
  private readonly handlers: Handlers;

  constructor(
    dial: (signal: AbortSignal) => Promise<MessageStream>,
    handlers: Handlers,
  ) {
    this.dial = dial;
    this.handlers = handlers;
  }

  public start(): void {
    if (!this.isStopped) return;
    this.isStopped = false;
    this.failures = 0;
    this.change({ status: LinkStatus.Connecting });
    void this.connect();
  }

  public stop(): void {
    this.isStopped = true;
    clearTimeout(this.timer);
    this.attempt?.abort();
    this.attempt = null;
    const { stream } = this;
    this.stream = null;
    stream?.close();
  }

  /** Does not wait for the next attempt, if one is not under way already. */
  public retry(): void {
    if (this.isStopped || this.stream || this.attempt) return;
    clearTimeout(this.timer);
    void this.connect();
  }

  /** For the moments when the link may have broken without a word. */
  public check(): void {
    if (this.stream) this.stream.checkAlive(ALIVE_LIMIT_MS);
    else this.retry();
  }

  /** An attempt under way knows only addresses of the previous network. */
  public changeNetwork(): void {
    this.attempt?.abort();
    this.attempt = null;
    this.check();
  }

  /** The stream works, but the machine cannot do what it is for. */
  public fail(problem: PlainProblem): void {
    const { stream } = this;
    this.stream = null;
    stream?.close();
    this.failures = ATTEMPTS_BEFORE_OFFLINE;
    this.plan({ problem });
  }

  private async connect(): Promise<void> {
    const attempt = new AbortController();
    this.attempt = attempt;
    try {
      const stream = await this.dial(attempt.signal);
      if (attempt.signal.aborted) return stream.close();
      this.attempt = null;
      this.use(stream);
    } catch (error) {
      if (attempt.signal.aborted) return;
      this.attempt = null;
      this.failures++;
      this.plan(
        error instanceof LinkFailed
          ? error.failure
          : { problem: LinkProblem.ChannelLost },
      );
    }
  }

  private use(stream: MessageStream): void {
    this.stream = stream;
    this.change({ status: LinkStatus.Online });
    this.handlers.onStream(stream);
    stream.listen({
      onMessage: (message) => {
        if (this.stream !== stream) return;
        this.failures = 0;
        this.handlers.onMessage(message);
      },
      onClosed: (reason) => {
        if (this.stream !== stream) return;
        this.stream = null;
        // Closed before it was of any use, so it counts as a failed attempt.
        this.failures++;
        this.plan({
          problem:
            reason === LinkCloseReason.ChatsUnavailable
              ? LinkProblem.ChatsUnavailable
              : reason === LinkCloseReason.DeviceRefused
                ? LinkProblem.DeviceRefused
                : LinkProblem.ChannelLost,
        });
      },
    });
  }

  private plan(failure: LinkFailure): void {
    if (this.isStopped) return;
    const isTemporary =
      this.failures < ATTEMPTS_BEFORE_OFFLINE &&
      !LASTING.has(failure.problem) &&
      failure.problem !== LinkProblem.MachineOffline;
    if (!isTemporary) this.change({ status: LinkStatus.Offline, failure });
    else if (this.state.status === LinkStatus.Online)
      this.change({ status: LinkStatus.Reconnecting });

    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => void this.connect(),
      retryDelayMs(failure, this.failures),
    );
  }

  private change(state: LinkState): void {
    this.state = state;
    this.handlers.onState(state);
  }
}
