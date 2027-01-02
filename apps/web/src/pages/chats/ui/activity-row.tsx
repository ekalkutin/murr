import type React from 'react';
import { useEffect, useState } from 'react';

import { AgentAvatar, AvatarMood, AvatarMotion } from '../../../shared/ui';
import type { ChatAgent } from '../model/chats-source';

type Props = {
  avatar: ChatAgent['avatar'];
  label: string;
  /** For the user, not for the model. */
  isWaiting: boolean;
  /** Without it the time does not matter. */
  since?: string;
};

const SHOW_ELAPSED_AFTER_S = 5;

const secondsSince = (at: string): number =>
  Math.floor((Date.now() - Date.parse(at)) / 1000);

const formatElapsed = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export const ActivityRow: React.FC<Props> = (props) => {
  const { avatar, label, isWaiting, since } = props;
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!since) return;
    const timer = setInterval(() => setElapsed(secondsSince(since)), 1000);
    return () => clearInterval(timer);
  }, [since]);

  return (
    <div className='flex animate-chat-entry items-center gap-2 text-[13px] text-muted-foreground'>
      <AgentAvatar
        avatar={avatar}
        mood={isWaiting ? AvatarMood.Waiting : AvatarMood.Working}
        motion={AvatarMotion.Lively}
        className='size-8'
      />
      <span className='min-w-0 shimmer truncate motion-reduce:shimmer-none'>
        {label}
      </span>
      {since && elapsed >= SHOW_ELAPSED_AFTER_S && (
        <span aria-hidden className='shrink-0 tabular-nums'>
          {formatElapsed(elapsed)}
        </span>
      )}
    </div>
  );
};
