import type React from 'react';

import { useMessages } from '../../../shared/i18n';
import { AgentAvatar } from '../../../shared/ui';
import type { ListedStatus } from '../model/all-chats';
import type { ChatAgent } from '../model/chats-source';

import { STATUS_VIEWS } from './listed-status-view';
import { ProgressMark } from './progress-mark';

type Props = {
  title: string;
  agent: ChatAgent;
  status: ListedStatus;
};

export const AllChatsRow: React.FC<Props> = (props) => {
  const { title, agent, status } = props;
  const t = useMessages('chats');
  const { label, tone, progress } = STATUS_VIEWS[status];

  return (
    <span className='grid h-9 w-full grid-cols-[--spacing(4)_minmax(0,1fr)_auto_auto] items-center gap-3 px-2 text-sm pointer-coarse:h-11'>
      <ProgressMark progress={progress} />
      <span className='truncate'>{title}</span>
      <span className={`text-[13px] ${tone}`}>{t(label)}</span>
      <AgentAvatar avatar={agent.avatar} className='size-4.5' />
    </span>
  );
};
