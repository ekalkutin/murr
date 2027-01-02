import { ClockIcon } from 'lucide-react';
import type React from 'react';

import {
  RuntimeUpdateStatus,
  type RuntimeDto,
} from '@murr/contracts/server/machines';
import { Spinner } from '@murr/ui/primitives/spinner';

import { useMessages } from '../../../shared/i18n';
import { runtimeState } from '../lib/runtime-state';

import { CommandHint } from './command-hint';
import { UpdateWaitingHint } from './update-waiting-hint';

type Props = {
  runtime: RuntimeDto;
  isUpdating: boolean;
  hasFailed: boolean;
  hasCancelFailed: boolean;
};

export const RuntimeStatus: React.FC<Props> = (props) => {
  const { runtime, isUpdating, hasFailed, hasCancelFailed } = props;
  const { availableVersion, updateStatus } = runtime;
  const { text, needsAttention, update } = runtimeState(runtime);
  const t = useMessages('machinesPage');

  if (isUpdating)
    return (
      <span
        role='status'
        className='flex items-start gap-1.5 text-[13px] leading-5 text-muted-foreground'
      >
        <Spinner
          role='presentation'
          aria-hidden
          className='mt-0.75 size-3.5 shrink-0'
        />
        {t(update?.progress ?? 'updating')}
      </span>
    );

  if (updateStatus === RuntimeUpdateStatus.Waiting && hasCancelFailed)
    return (
      <span role='alert' className='text-[13px] leading-5 text-destructive'>
        {t('cancelUpdateFailed')}
      </span>
    );

  if (updateStatus === RuntimeUpdateStatus.Waiting)
    return (
      <span
        role='status'
        className='flex items-start gap-1.5 text-[13px] leading-5 text-balance text-muted-foreground'
      >
        <ClockIcon aria-hidden className='mt-0.75 size-3.5 shrink-0' />
        <UpdateWaitingHint />
      </span>
    );

  if (hasFailed && update)
    return (
      <span className='text-[13px] leading-5 text-destructive'>
        <CommandHint command={update.command}>{t(update.failure)}</CommandHint>
      </span>
    );

  if (!text) return null;

  if (needsAttention)
    return (
      <span className='text-[13px] leading-5 text-warning-text'>{t(text)}</span>
    );

  return (
    <span className='text-[13px] leading-5 text-muted-foreground tabular-nums'>
      {availableVersion
        ? t('updateAvailable', { version: availableVersion })
        : t(text)}
    </span>
  );
};
