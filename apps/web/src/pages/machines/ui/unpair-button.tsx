import { UnplugIcon } from 'lucide-react';
import type React from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';
import { Notice } from '@murr/ui/components/notice';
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

import { errorKey, useErrorText } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { useUnpairMachineMutation } from '../api/machines-api';

type Props = {
  machine: MachineDto;
};

export const UnpairButton: React.FC<Props> = (props) => {
  const { id, name } = props.machine;
  const [unpair, { error, isLoading, isSuccess }] = useUnpairMachineMutation();
  const t = useMessages('machinesPage');
  const errorText = useErrorText();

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
        {error && (
          <Notice variant='destructive'>
            {errorText({ message: errorKey(error) })}
          </Notice>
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
