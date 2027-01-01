import type React from 'react';
import { useRouteError } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { ErrorKind, errorKind } from '../../../shared/api';
import { useMessages } from '../../../shared/i18n';

export const ErrorPage: React.FC = () => {
  const error = useRouteError();
  const t = useMessages('errorPage');
  const kind = navigator.onLine ? errorKind(error) : ErrorKind.Connection;

  return (
    <main className='flex min-h-svh flex-col items-center justify-center gap-2 px-6 text-center'>
      <title>Murr</title>
      <h1 className='text-2xl/7.5 font-semibold'>{t(`${kind}.title`)}</h1>
      <p className='text-[15px] leading-[22px] text-description'>
        {t(`${kind}.description`)}
      </p>
      <Button
        className='mt-4 h-10 rounded-full px-6'
        onClick={() => location.reload()}
      >
        {t('retry')}
      </Button>
    </main>
  );
};
