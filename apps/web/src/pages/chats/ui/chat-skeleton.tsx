import type React from 'react';

import { Skeleton } from '@murr/ui/primitives/skeleton';

import { useMessages } from '../../../shared/i18n';

export const ChatSkeleton: React.FC = () => {
  const t = useMessages('chats');

  return (
    <div
      role='status'
      aria-label={t('loading')}
      className='mx-auto flex w-full max-w-chat flex-1 flex-col gap-3 px-3 pt-10'
    >
      <Skeleton className='bg-control-active h-10 w-2/5 self-end rounded-chat-bubble!' />
      <Skeleton className='bg-control-active h-24 w-3/5 rounded-chat-bubble!' />
      <Skeleton className='bg-control-active h-10 w-1/3 rounded-chat-bubble!' />
    </div>
  );
};
