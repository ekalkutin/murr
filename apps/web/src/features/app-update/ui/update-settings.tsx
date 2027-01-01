import { RefreshCwIcon } from 'lucide-react';
import type React from 'react';
import { Suspense } from 'react';

import {
  UpdateStatusKind,
  type UpdaterApi,
  type UpdaterState,
} from '@murr/platform';
import { Button } from '@murr/ui/primitives/button';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@murr/ui/primitives/popover';
import { Switch } from '@murr/ui/primitives/switch';

import { useMessages } from '../../../shared/i18n';
import { useUpdater } from '../model/use-updater';

type Props = {
  size?: React.ComponentProps<typeof Button>['size'];
  updater: UpdaterApi;
  state: UpdaterState;
};

const SettingsPopover: React.FC<Props> = (props) => {
  const { updater, state, size = 'icon-lg' } = props;
  const { currentVersion, automaticChecks, status } = state;
  const t = useMessages('appUpdate');

  const statusText = () => {
    switch (status.kind) {
      case UpdateStatusKind.Idle:
        return null;
      case UpdateStatusKind.Checking:
        return t('checking');
      case UpdateStatusKind.UpToDate:
        return t('upToDate');
      case UpdateStatusKind.Downloading:
        return t('downloading', {
          version: status.version,
          percent: status.percent,
        });
      case UpdateStatusKind.Ready:
        return t('ready', { version: status.version });
      case UpdateStatusKind.Error:
        return t('error');
    }
  };

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant='ghost'
            size={size}
            className={`text-muted-foreground ${size === 'icon-lg' ? 'rounded-full' : ''}`}
            aria-label={t('title')}
          />
        }
      >
        <RefreshCwIcon />
      </PopoverTrigger>
      <PopoverContent align='end' className='gap-4 p-4'>
        <PopoverHeader>
          <PopoverTitle>{t('title')}</PopoverTitle>
          <PopoverDescription>
            {t('currentVersion', { version: currentVersion })}
          </PopoverDescription>
        </PopoverHeader>
        <label className='flex items-center justify-between gap-4'>
          {t('automaticChecks')}
          <Switch
            checked={automaticChecks}
            onCheckedChange={(enabled) =>
              void updater.setAutomaticChecks(enabled)
            }
          />
        </label>
        <p role='status' className='text-muted-foreground empty:hidden'>
          {statusText()}
        </p>
        {status.kind === UpdateStatusKind.Ready ? (
          <Button size='lg' onClick={() => void updater.install()}>
            {t('install')}
          </Button>
        ) : (
          <Button
            size='lg'
            variant='secondary'
            disabled={
              status.kind === UpdateStatusKind.Checking ||
              status.kind === UpdateStatusKind.Downloading
            }
            onClick={() => void updater.check()}
          >
            {t('check')}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
};

export const UpdateSettings: React.FC<Pick<Props, 'size'>> = (props) => {
  const current = useUpdater();
  if (!current) return null;

  return (
    <Suspense fallback={null}>
      <SettingsPopover {...current} {...props} />
    </Suspense>
  );
};
