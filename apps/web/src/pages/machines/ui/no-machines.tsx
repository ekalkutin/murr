import { MonitorIcon } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '@murr/ui/primitives/empty';

import { useMessages } from '../../../shared/i18n';

type Props = {
  onAdd: () => void;
};

export const NoMachines: React.FC<Props> = (props) => {
  const { onAdd } = props;
  const t = useMessages('machinesPage');

  return (
    <Empty className='overflow-y-auto select-none'>
      <EmptyMedia className='text-muted-foreground'>
        <MonitorIcon className='size-10' />
      </EmptyMedia>
      <EmptyHeader>
        <h2 className='text-2xl/7.5 font-semibold'>{t('emptyTitle')}</h2>
        <EmptyDescription className='text-[15px]/5.5'>
          {t('emptyDescription')}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button size='lg' onClick={onAdd}>
          {t('add')}
        </Button>
      </EmptyContent>
    </Empty>
  );
};
