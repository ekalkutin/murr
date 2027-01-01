import { UnplugIcon } from 'lucide-react';
import type React from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@murr/ui/primitives/alert-dialog';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { useUnpairMachineMutation } from '../api/machines-api';

type Props = {
  machine: MachineDto;
};

export const UnpairButton: React.FC<Props> = (props) => {
  const { id, name } = props.machine;
  const [unpair, { isError, isLoading, isSuccess }] =
    useUnpairMachineMutation();
  const t = useMessages('machinesPage');

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            variant='secondary'
            aria-label={t('unpairMachine', { name })}
          />
        }
      >
        {t('unpair')}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UnplugIcon className='size-5' />
          </AlertDialogMedia>
          <AlertDialogTitle>{t('unpairTitle', { name })}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('unpairDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {isError && (
          <p role='alert' className='text-sm text-destructive'>
            {t('unpairFailed')}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel variant='ghost' size='lg'>
            {t('cancel')}
          </AlertDialogCancel>
          <Button
            size='lg'
            variant='destructive'
            disabled={isLoading || isSuccess}
            onClick={() => void unpair(id)}
          >
            {t('unpair')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
