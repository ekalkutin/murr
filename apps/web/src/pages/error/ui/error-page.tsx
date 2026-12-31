import type React from 'react';
import { useRouteError } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { ConnectionError } from '../../../shared/api';
import { useMessages } from '../../../shared/i18n';

export const ErrorPage: React.FC = () => {
  const error = useRouteError();
  const t = useMessages('errorPage');
  const reason =
    error instanceof ConnectionError || !navigator.onLine
      ? 'connection'
      : 'unexpected';

  return (
    <main className='flex min-h-svh flex-col items-center justify-center gap-2 px-6 text-center font-reading tracking-[0.01rem]'>
      <title>Murr</title>
      <h1 className='text-2xl font-semibold tracking-[-0.03em]'>
        {t(`${reason}.title`)}
      </h1>
      <p className='text-[15px] leading-[22px] text-description'>
        {t(`${reason}.description`)}
      </p>
      <Button
        className='mt-4 h-10 rounded-full px-4 text-[15px]'
        onClick={() => location.reload()}
      >
        {t('retry')}
      </Button>
    </main>
  );
};
