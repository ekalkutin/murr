import { ListedStatus } from '../model/all-chats';

import { Progress } from './progress-mark';

const Tone = {
  Quiet: 'text-muted-foreground',
  Working: 'text-description',
  Attention: 'text-chat-accent-text',
  Danger: 'text-destructive',
} as const;

export const STATUS_VIEWS = {
  [ListedStatus.NeedsAnswer]: {
    label: 'statusNeedsAnswer',
    tone: Tone.Attention,
    progress: Progress.Active,
  },
  [ListedStatus.NotSent]: {
    label: 'statusNotSent',
    tone: Tone.Danger,
    progress: Progress.Failed,
  },
  [ListedStatus.Failed]: {
    label: 'statusFailed',
    tone: Tone.Danger,
    progress: Progress.Failed,
  },
  [ListedStatus.Interrupted]: {
    label: 'statusInterrupted',
    tone: Tone.Danger,
    progress: Progress.Failed,
  },
  [ListedStatus.Answered]: {
    label: 'statusAnswered',
    tone: Tone.Attention,
    progress: Progress.Done,
  },
  [ListedStatus.Working]: {
    label: 'statusWorking',
    tone: Tone.Working,
    progress: Progress.Active,
  },
  [ListedStatus.NotStarted]: {
    label: 'statusNotStarted',
    tone: Tone.Quiet,
    progress: Progress.Pending,
  },
  [ListedStatus.Stopped]: {
    label: 'statusStopped',
    tone: Tone.Quiet,
    progress: Progress.Stopped,
  },
  [ListedStatus.Done]: {
    label: 'statusDone',
    tone: Tone.Quiet,
    progress: Progress.Done,
  },
} as const;
