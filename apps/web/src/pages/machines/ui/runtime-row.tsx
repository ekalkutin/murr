import type React from 'react';

import {
  RuntimeUpdateStatus,
  type RuntimeDto,
} from '@murr/contracts/server/machines';
import {
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from '@murr/ui/primitives/item';

import { RUNTIME_NAMES } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { RuntimeLogo } from '../../../shared/ui';
import {
  useCancelRuntimeUpdateMutation,
  useUpdateRuntimeMutation,
} from '../api/runtime-api';

import { RuntimeActions } from './runtime-actions';
import { RuntimeStatus } from './runtime-status';

type Props = {
  runtime: RuntimeDto;
  /** Without a connection the last known status may be wrong. */
  isKnown: boolean;
};

export const RuntimeRow: React.FC<Props> = (props) => {
  const { runtime, isKnown } = props;
  const { id, kind, version, updateStatus } = runtime;
  const [updateRuntime, { isError, isLoading }] = useUpdateRuntimeMutation();
  const [cancelUpdate, { isError: hasCancelFailed, isLoading: isCancelling }] =
    useCancelRuntimeUpdateMutation();
  const isUpdating = isLoading || updateStatus === RuntimeUpdateStatus.Updating;
  const hasFailed = isError || updateStatus === RuntimeUpdateStatus.Failed;
  const t = useMessages('machinesPage');

  return (
    <Item
      role='listitem'
      size='sm'
      className='flex-nowrap gap-x-4! max-sm:py-2!'
    >
      <ItemMedia
        className={`w-9 translate-y-0! self-center! max-sm:h-10.5 max-sm:self-start! [&>svg]:size-4.5 ${isKnown ? '' : 'opacity-50'}`}
      >
        <RuntimeLogo kind={kind} />
      </ItemMedia>
      <div className='flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2'>
        <ItemContent className='max-w-full shrink-0! grow-999! justify-center max-sm:min-h-10.5 sm:flex-row! sm:items-center sm:justify-between'>
          <ItemTitle
            className={`items-baseline gap-x-2 whitespace-nowrap ${isKnown ? '' : 'text-muted-foreground'}`}
          >
            {RUNTIME_NAMES[kind]}
            <span className='text-[13px] text-muted-foreground tabular-nums'>
              {version ?? t('runtimeNotInstalled')}
            </span>
          </ItemTitle>
          {isKnown && (
            <RuntimeStatus
              runtime={runtime}
              isUpdating={isUpdating}
              hasFailed={hasFailed}
              hasCancelFailed={hasCancelFailed}
            />
          )}
        </ItemContent>
        {isKnown && !isUpdating && (
          <RuntimeActions
            runtime={runtime}
            onUpdate={() => void updateRuntime(id)}
            onCancelUpdate={() => void cancelUpdate(id)}
            isCancelling={isCancelling}
          />
        )}
      </div>
    </Item>
  );
};
