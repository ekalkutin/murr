import type React from 'react';

import { NightScene } from '@murr/ui/brand';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '@murr/ui/primitives/empty';

import { useMessages } from '../../../shared/i18n';
import { Page } from '../../../shared/ui';

export const AgentsPage: React.FC = () => {
  const t = useMessages('agentsPage');

  return (
    <Page title={t('title')}>
      <Empty className='overflow-y-auto'>
        <EmptyMedia className='w-full max-w-md'>
          <NightScene
            className='h-56 w-full overflow-hidden rounded-3xl'
            label={t('scene')}
            pose='work'
          />
        </EmptyMedia>
        <EmptyHeader>
          <h2 className='text-2xl/7.5 font-semibold'>{t('emptyTitle')}</h2>
          <EmptyDescription className='text-[15px]/5.5'>
            {t('emptyDescription')}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </Page>
  );
};
