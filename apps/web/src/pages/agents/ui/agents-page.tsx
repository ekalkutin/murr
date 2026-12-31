import type React from 'react';

import { NightScene } from '@murr/ui/brand';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '@murr/ui/primitives/empty';

import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';

export const AgentsPage: React.FC = () => {
  const t = useMessages('agentsPage');

  return (
    <Empty className='overflow-y-auto'>
      <title>{pageTitle(t('title'))}</title>
      <EmptyMedia className='w-full max-w-md'>
        <NightScene
          className='h-56 w-full overflow-hidden rounded-3xl'
          label={t('scene')}
          pose='work'
        />
      </EmptyMedia>
      <EmptyHeader>
        <h1 className='text-2xl font-semibold tracking-[-0.03em]'>
          {t('emptyTitle')}
        </h1>
        <EmptyDescription className='text-[15px]'>
          {t('emptyDescription')}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};
