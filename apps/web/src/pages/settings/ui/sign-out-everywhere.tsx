import { LogOutIcon } from 'lucide-react';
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
  AlertDialogTrigger,
} from '@murr/ui/primitives/alert-dialog';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { useSignOutEverywhereMutation } from '../../../shared/session';

import { SettingRow } from './setting-row';

export const SignOutEverywhere: React.FC = () => {
  const [signOut, { isError, isLoading }] = useSignOutEverywhereMutation();
  const t = useMessages('settingsPage');

  return (
    <SettingRow
      title={t('allDevices')}
      description={t('allDevicesDescription')}
    >
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant='secondary' />}>
          {t('signOutEverywhere')}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <LogOutIcon className='size-5' />
            </AlertDialogMedia>
            <AlertDialogTitle>{t('signOutEverywhereTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('signOutEverywhereDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {isError && (
            <Notice variant='destructive'>{t('signOutFailed')}</Notice>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel variant='ghost' size='lg'>
              {t('cancel')}
            </AlertDialogCancel>
            <Button
              size='lg'
              variant='destructive'
              disabled={isLoading}
              onClick={() => void signOut()}
            >
              {t('signOutEverywhere')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingRow>
  );
};
