import { CircleAlertIcon, CircleStopIcon, RotateCcwIcon } from 'lucide-react';
import type React from 'react';

import {
  RunFailureCode,
  RunStatus,
  type RunDto,
} from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

type Props = {
  run: RunDto;
  /** Without it the run cannot be continued. */
  onContinue?: () => void;
  isDisabled: boolean;
};

export const RunOutcome: React.FC<Props> = (props) => {
  const { run, onContinue, isDisabled } = props;
  const t = useMessages('chats');

  if (run.status === RunStatus.Cancelled)
    return (
      <p className='flex items-center gap-2 px-3 text-[13px] text-muted-foreground'>
        <CircleStopIcon aria-hidden className='size-4 shrink-0' />
        {t('runCancelled')}
      </p>
    );

  const isTightened =
    run.status === RunStatus.Failed &&
    run.failureCode === RunFailureCode.PermissionsTightened;
  const isFailed = run.status === RunStatus.Failed && !isTightened;
  const Icon = isFailed ? CircleAlertIcon : RotateCcwIcon;

  return (
    <div
      className={`flex w-fit max-w-chat-bubble animate-chat-entry flex-wrap items-center gap-x-4 gap-y-2 rounded-chat-bubble py-2.5 pr-2.5 pl-4 text-sm/5 ${isFailed ? 'bg-(--destructive-surface) text-destructive' : 'bg-warning-surface text-warning-text'}`}
    >
      <div className='flex min-w-0 gap-2 py-1.5 pr-2'>
        <Icon aria-hidden className='mt-0.5 size-4 shrink-0' />
        <div className='min-w-0'>
          <p>
            {t(
              isTightened
                ? 'permissionsTightened'
                : isFailed
                  ? 'runFailed'
                  : 'runInterrupted',
            )}
          </p>
          {run.status === RunStatus.Failed && run.failureReason && (
            <p className='mt-0.5 text-[13px]/5 wrap-anywhere text-description'>
              {run.failureReason}
            </p>
          )}
        </div>
      </div>
      {onContinue && (
        <Button
          className='ml-auto rounded-full px-3'
          disabled={isDisabled}
          onClick={onContinue}
        >
          {t('continue')}
        </Button>
      )}
    </div>
  );
};
