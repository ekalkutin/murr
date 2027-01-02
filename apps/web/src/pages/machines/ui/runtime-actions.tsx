import { ClockIcon } from 'lucide-react';
import React from 'react';

import {
  RuntimeUpdateStatus,
  type RuntimeDto,
} from '@murr/contracts/server/machines';
import { WarningBadge } from '@murr/ui/components/warning-badge';
import { Button } from '@murr/ui/primitives/button';
import { Spinner } from '@murr/ui/primitives/spinner';

import { RUNTIME_NAMES } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { useUpdateRuntimeMutation } from '../api/runtime-api';
import { runtimeState } from '../lib/runtime-state';

import { CommandHint } from './command-hint';
import { CommandPopover } from './command-popover';

type Props = {
  runtime: RuntimeDto;
};

export const RuntimeActions: React.FC<Props> = (props) => {
  const { runtime } = props;
  const { id, kind, availableVersion, updateStatus } = runtime;
  const name = RUNTIME_NAMES[kind];
  const { text, needsAttention, update, signInCommand } = runtimeState(runtime);
  const [updateRuntime, { isError, isLoading }] = useUpdateRuntimeMutation();
  const t = useMessages('machinesPage');

  if (isLoading || updateStatus === RuntimeUpdateStatus.Updating)
    return (
      <span
        role='status'
        className='flex items-center gap-2 text-[13px] text-muted-foreground'
      >
        <Spinner role='presentation' aria-hidden />
        {t(update?.progress ?? 'updating')}
      </span>
    );

  const hasFailed = isError || updateStatus === RuntimeUpdateStatus.Failed;

  const isWaiting = updateStatus === RuntimeUpdateStatus.Waiting;

  const statusText = () => {
    if (isWaiting)
      return (
        <span
          role='status'
          className='flex items-center gap-2 text-[13px] text-muted-foreground'
        >
          <ClockIcon aria-hidden className='size-4 shrink-0' />
          {t('updateWaiting')}
        </span>
      );
    if (hasFailed && update)
      return (
        <span className='text-[13px] text-destructive'>
          <CommandHint command={update.command}>
            {t(update.failure)}
          </CommandHint>
        </span>
      );
    if (!text) return null;
    if (needsAttention) return <WarningBadge>{t(text)}</WarningBadge>;
    return (
      <span className='text-[13px] text-muted-foreground tabular-nums'>
        {availableVersion
          ? t('updateAvailable', { version: availableVersion })
          : t(text)}
      </span>
    );
  };

  return (
    <React.Fragment>
      {statusText()}
      <div className='flex items-center gap-2 empty:hidden'>
        {signInCommand && (
          <CommandPopover
            command={signInCommand}
            align='end'
            trigger={
              <Button
                variant='secondary'
                size='sm'
                aria-label={`${t('signIn')}: ${name}`}
              >
                {t('signIn')}
              </Button>
            }
          />
        )}
        {update && !isWaiting && (
          <Button
            variant='secondary'
            size='sm'
            aria-label={`${t(update.label)}: ${name}`}
            onClick={() => void updateRuntime(id)}
          >
            {t(update.label)}
          </Button>
        )}
      </div>
    </React.Fragment>
  );
};
