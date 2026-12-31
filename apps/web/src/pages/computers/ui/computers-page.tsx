import { MonitorIcon } from 'lucide-react';
import type React from 'react';

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '@murr/ui/primitives/empty';

import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';

export const ComputersPage: React.FC = () => {
  const t = useMessages('computersPage');

  return (
    <Empty className='overflow-y-auto'>
      <title>{pageTitle(t('title'))}</title>
      <EmptyMedia className='text-muted-foreground'>
        <MonitorIcon className='size-10' strokeWidth={1.5} />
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
