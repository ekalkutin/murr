import { ShieldAlertIcon } from 'lucide-react';
import type React from 'react';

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
} from '@murr/ui/primitives/alert-dialog';
import { Button } from '@murr/ui/primitives/button';

import { errorKey, useErrorText } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { useDisownNewDeviceMutation } from '../api/new-devices-api';

type Props = {
  sessionId: string;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  onDone: () => void;
};

export const DisownDialog: React.FC<Props> = (props) => {
  const { sessionId, isOpen, setIsOpen, onDone } = props;
  const [disown, { error, isLoading }] = useDisownNewDeviceMutation();
  const t = useMessages('newDevice');
  const errorText = useErrorText();

  const disconnect = async () => {
    const { error: failure } = await disown(sessionId);
    if (!failure) onDone();
  };

  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <ShieldAlertIcon className='size-5' />
          </AlertDialogMedia>
          <AlertDialogTitle>{t('confirmTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('confirmDescription')}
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
            disabled={isLoading}
            onClick={() => void disconnect()}
          >
            {t('disconnect')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
