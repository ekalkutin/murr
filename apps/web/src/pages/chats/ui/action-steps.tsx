import { CheckIcon, LoaderIcon, MinusIcon, XIcon } from 'lucide-react';
import type React from 'react';

import { ActionStatus, type ActionDto } from '@murr/contracts/daemon/chats';
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@murr/ui/primitives/trace';

import { useMessages } from '../../../shared/i18n';

type Props = {
  actions: ActionDto[];
};

const ICONS = {
  [ActionStatus.Pending]: LoaderIcon,
  [ActionStatus.Running]: LoaderIcon,
  [ActionStatus.Completed]: CheckIcon,
  [ActionStatus.Failed]: XIcon,
  [ActionStatus.Cancelled]: MinusIcon,
};

const lineStatus = (status: ActionStatus) => {
  if (status === ActionStatus.Running) return 'running';
  if (status === ActionStatus.Failed) return 'error';
  return undefined;
};

export const ActionSteps: React.FC<Props> = (props) => {
  const { actions } = props;
  const t = useMessages('chats');

  return (
    <TraceCollapsible className='animate-chat-entry px-3'>
      <TraceCollapsibleTrigger className='text-[13px]'>
        {t('steps', { count: actions.length })}
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent className='flex flex-col gap-1.5'>
        {actions.map(({ id, status, title }) => {
          const Icon = ICONS[status];

          return (
            <TraceLine
              key={id}
              status={lineStatus(status)}
              className='text-[13px]'
            >
              <TraceIcon>
                <Icon className='size-3.5' />
              </TraceIcon>
              <TraceTitle>{title}</TraceTitle>
              {status === ActionStatus.Failed && (
                <TraceDescription>{t('stepFailed')}</TraceDescription>
              )}
            </TraceLine>
          );
        })}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
};
