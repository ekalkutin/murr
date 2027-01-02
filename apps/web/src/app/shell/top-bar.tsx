import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { MurrMark } from '@murr/ui/brand';
import { Button } from '@murr/ui/primitives/button';

import { UpdateSettings } from '../../features/app-update';
import { Routes } from '../../shared/config';
import { useMessages } from '../../shared/i18n';

import { useRouteHistory } from './use-route-history';

/** Phones have their own way back and no room for the buttons. */
const historyButton = 'text-navigation pointer-coarse:max-md:hidden';

export const TopBar: React.FC = () => {
  const { canGoBack, canGoForward, goBack, goForward } = useRouteHistory();
  const t = useMessages('shell');

  return (
    <React.Fragment>
      <Link
        to={Routes.Home}
        aria-label='Murr'
        className='relative z-10 col-start-1 row-start-1 mt-0.5 place-self-center rounded-sm'
      >
        <MurrMark className='size-5' />
      </Link>
      <div className='relative z-10 col-start-2 row-start-1 flex items-center gap-0.75 pt-0.5 md:pl-3'>
        <Button
          variant='ghost'
          size='icon-sm'
          className={historyButton}
          aria-label={t('back')}
          disabled={!canGoBack}
          onClick={goBack}
        >
          <ArrowLeftIcon />
        </Button>
        <Button
          variant='ghost'
          size='icon-sm'
          className={historyButton}
          aria-label={t('forward')}
          disabled={!canGoForward}
          onClick={goForward}
        >
          <ArrowRightIcon />
        </Button>
        <UpdateSettings size='icon-sm' />
      </div>
    </React.Fragment>
  );
};
