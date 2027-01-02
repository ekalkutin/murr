import type React from 'react';

import { Skeleton } from '@murr/ui/primitives/skeleton';

import { useMessages } from '../../../shared/i18n';

export const MemorySkeleton: React.FC = () => {
  const t = useMessages('agentMemory');

  return (
    <div role='status' aria-label={t('loading')} className='flex flex-1'>
      <div className='flex w-full flex-col gap-3 border-input p-3 @2xl:w-60 @2xl:border-r'>
        <Skeleton className='bg-control-active h-3.5 w-2/5' />
        <Skeleton className='bg-control-active h-5 w-4/5' />
      </div>
      <div className='hidden flex-1 flex-col gap-2.5 p-3 @2xl:flex'>
        <Skeleton className='bg-control-active h-4 w-3/5' />
        <Skeleton className='bg-control-active h-4 w-4/5' />
        <Skeleton className='bg-control-active h-4 w-2/5' />
      </div>
    </div>
  );
};
