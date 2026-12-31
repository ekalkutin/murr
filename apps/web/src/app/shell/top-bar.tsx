import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import type React from 'react';
import { Link } from 'react-router';

import { MurrMark } from '@murr/ui/brand';
import { Button } from '@murr/ui/primitives/button';

import { UpdateSettings } from '../../features/app-update';
import { Routes } from '../../shared/config';
import { useMessages } from '../../shared/i18n';

import { useRouteHistory } from './use-route-history';

export const TopBar: React.FC = () => {
  const { canGoBack, canGoForward, goBack, goForward } = useRouteHistory();
  const t = useMessages('shell');

  return (
    <header className='col-span-full flex h-9.5 items-center pt-0.5 pointer-coarse:h-13'>
      <div className='grid w-13 shrink-0 place-items-center'>
        <Link to={Routes.Home} aria-label='Murr' className='rounded-md'>
          <MurrMark className='size-5' />
        </Link>
      </div>
      <div className='flex items-center gap-0.75 text-muted-foreground md:pl-3'>
        <Button
          variant='ghost'
          size='icon-sm'
          className='rounded-md pointer-coarse:size-11 [&_svg]:size-4'
          aria-label={t('back')}
          disabled={!canGoBack}
          onClick={goBack}
        >
          <ArrowLeftIcon />
        </Button>
        <Button
          variant='ghost'
          size='icon-sm'
          className='rounded-md pointer-coarse:size-11 [&_svg]:size-4'
          aria-label={t('forward')}
          disabled={!canGoForward}
          onClick={goForward}
        >
          <ArrowRightIcon />
        </Button>
      </div>
      <div className='ml-auto pr-1'>
        <UpdateSettings className='size-7 rounded-md pointer-coarse:size-11' />
      </div>
    </header>
  );
};
