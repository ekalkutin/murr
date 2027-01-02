import React from 'react';

import {
  RuntimeUpdateStatus,
  type RuntimeDto,
} from '@murr/contracts/server/machines';
import { Button } from '@murr/ui/primitives/button';
import { ItemActions } from '@murr/ui/primitives/item';

import { RUNTIME_NAMES } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { createClickGuard } from '../lib/click-guard';
import { runtimeState } from '../lib/runtime-state';

import { CommandPopover } from './command-popover';

type Props = {
  runtime: RuntimeDto;
  onUpdate: () => void;
  onCancelUpdate: () => void;
  isCancelling: boolean;
};

export const RuntimeActions: React.FC<Props> = (props) => {
  const { runtime, onUpdate, onCancelUpdate, isCancelling } = props;
  const name = RUNTIME_NAMES[runtime.kind];
  const { update, signInCommand } = runtimeState(runtime);
  const isWaiting = runtime.updateStatus === RuntimeUpdateStatus.Waiting;
  const canUpdate = update && !isWaiting;
  const [guard] = React.useState(createClickGuard);
  const t = useMessages('machinesPage');

  // "Update" appears right under the pointer that has clicked "Cancel".
  React.useLayoutEffect(
    () => (isWaiting ? guard.hold : undefined),
    [guard, isWaiting],
  );

  if (!signInCommand && !canUpdate && !isWaiting) return null;

  return (
    <ItemActions
      className={`grow *:flex-1 ${signInCommand && (canUpdate || isWaiting) ? 'max-sm:basis-full' : ''}`}
    >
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
      {isWaiting && (
        <Button
          variant='secondary'
          size='sm'
          aria-label={`${t('cancelUpdate')}: ${name}`}
          disabled={isCancelling}
          onClick={onCancelUpdate}
        >
          {t('cancelUpdate')}
        </Button>
      )}
      {canUpdate && (
        <Button
          variant='secondary'
          size='sm'
          aria-label={`${t(update.label)}: ${name}`}
          onClick={() => {
            if (guard.accepts()) onUpdate();
          }}
        >
          {t(update.label)}
        </Button>
      )}
    </ItemActions>
  );
};
