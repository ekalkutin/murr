import type React from 'react';

import { Spinner } from '@murr/ui/primitives/spinner';

import { useMessages } from '../../../shared/i18n';
import { McpServerState } from '../model/mcp-server-state';

type Props = {
  state: McpServerState;
  className?: string;
};

const LOOKS: Record<
  McpServerState,
  { text: React.ComponentProps<'span'>['className']; dot: string | null }
> = {
  [McpServerState.Checking]: { text: 'text-muted-foreground', dot: null },
  [McpServerState.Works]: { text: 'text-muted-foreground', dot: 'bg-success' },
  [McpServerState.SignInNeeded]: {
    text: 'text-warning-text',
    dot: 'bg-warning-text',
  },
  [McpServerState.KeyRefused]: {
    text: 'text-destructive',
    dot: 'bg-destructive',
  },
  [McpServerState.CommandNotFound]: {
    text: 'text-destructive',
    dot: 'bg-destructive',
  },
  [McpServerState.Failed]: { text: 'text-destructive', dot: 'bg-destructive' },
  [McpServerState.Unreachable]: {
    text: 'text-destructive',
    dot: 'bg-destructive',
  },
};

const TEXTS = {
  [McpServerState.Checking]: 'checking',
  [McpServerState.Works]: 'works',
  [McpServerState.SignInNeeded]: 'signInNeeded',
  [McpServerState.KeyRefused]: 'keyRefused',
  [McpServerState.CommandNotFound]: 'commandNotFound',
  [McpServerState.Failed]: 'failed',
  [McpServerState.Unreachable]: 'unreachable',
} as const;

export const McpStateNote: React.FC<Props> = (props) => {
  const { state, className = '' } = props;
  const { text, dot } = LOOKS[state];
  const t = useMessages('agentMcp');

  return (
    <span className={`flex items-center gap-1.5 ${text} ${className}`}>
      {dot ? (
        <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${dot}`} />
      ) : (
        <Spinner aria-hidden role={undefined} className='size-3 shrink-0' />
      )}
      {t(TEXTS[state])}
    </span>
  );
};
