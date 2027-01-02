import type React from 'react';
import { Link } from 'react-router';

import { NightScene } from '@murr/ui/brand';
import { Button } from '@murr/ui/primitives/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '@murr/ui/primitives/empty';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';

export const NoAgents: React.FC = () => {
  const t = useMessages('agentsPage');

  return (
    <Empty className='overflow-y-auto select-none'>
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
      <EmptyContent>
        <Button
          size='lg'
          nativeButton={false}
          render={<Link to={Routes.NewAgent} />}
        >
          {t('create')}
        </Button>
      </EmptyContent>
    </Empty>
  );
};
