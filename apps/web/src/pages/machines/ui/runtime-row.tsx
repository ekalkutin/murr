import type React from 'react';

import type { RuntimeDto } from '@murr/contracts/server/machines';
import { WarningBadge } from '@murr/ui/components/warning-badge';
import { Button } from '@murr/ui/primitives/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from '@murr/ui/primitives/item';

import { useMessages } from '../../../shared/i18n';
import { runtimeState } from '../lib/runtime-state';
import { RUNTIMES } from '../lib/runtimes';

import { CommandPopover } from './command-popover';
import { RuntimeLogo } from './runtime-logo';

type Props = {
  runtime: RuntimeDto;
  /** Without a connection the last known status may be wrong. */
  isKnown: boolean;
};

export const RuntimeRow: React.FC<Props> = (props) => {
  const { runtime, isKnown } = props;
  const { kind, version } = runtime;
  const { name } = RUNTIMES[kind];
  const { text, needsAttention, fix } = runtimeState(runtime);
  const t = useMessages('machinesPage');

  return (
    <Item role='listitem' size='sm'>
      <ItemMedia
        className={`translate-y-0! self-center! [&>svg]:size-4.5 ${isKnown ? '' : 'opacity-50'}`}
      >
        <RuntimeLogo kind={kind} />
      </ItemMedia>
      <ItemContent className='min-w-min! flex-1!'>
        <ItemTitle
          className={`flex-wrap items-baseline gap-x-2 gap-y-0 whitespace-nowrap ${isKnown ? '' : 'text-muted-foreground'}`}
        >
          {name}
          <span className='text-[13px] text-muted-foreground tabular-nums'>
            {version ?? t('runtimeNotInstalled')}
          </span>
        </ItemTitle>
      </ItemContent>
      <ItemActions className='ms-auto'>
        {isKnown &&
          text &&
          (needsAttention ? (
            <WarningBadge>{t(text)}</WarningBadge>
          ) : (
            <span className='text-[13px] text-muted-foreground'>{t(text)}</span>
          ))}
        {isKnown && fix && (
          <CommandPopover
            command={fix.command}
            align='end'
            trigger={
              <Button
                variant='secondary'
                size='sm'
                aria-label={`${t(fix.label)}: ${name}`}
              >
                {t(fix.label)}
              </Button>
            }
          />
        )}
      </ItemActions>
    </Item>
  );
};
