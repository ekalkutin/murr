import type React from 'react';

import { Skeleton } from '@murr/ui/primitives/skeleton';

import { useMessages } from '../../../shared/i18n';

const ROWS = [1, 2, 3, 4];

export const AllChatsSkeleton: React.FC = () => {
  const t = useMessages('chats');

  return (
    <div
      role='status'
      aria-label={t('loading')}
      className='mx-auto flex w-full max-w-xl flex-col gap-5 px-5 pt-8'
    >
      {ROWS.map((row) => (
        <Skeleton key={row} className='bg-control-active h-5 w-full' />
      ))}
    </div>
  );
};
