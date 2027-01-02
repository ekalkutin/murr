import type React from 'react';

import { Skeleton } from '@murr/ui/primitives/skeleton';

import { useMessages } from '../../../shared/i18n';

export const SkillFilesSkeleton: React.FC = () => {
  const t = useMessages('agentSkills');

  return (
    <div
      role='status'
      aria-label={t('previewLoading')}
      className='flex flex-col gap-2.5'
    >
      <Skeleton className='bg-control-active h-4 w-1/5' />
      <Skeleton className='bg-control-active h-40 w-full' />
    </div>
  );
};
