import type React from 'react';

import type { RuntimeDto } from '@murr/contracts/server/machines';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from '@murr/ui/primitives/item';

import { RUNTIME_NAMES } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { RuntimeLogo } from '../../../shared/ui';

import { RuntimeActions } from './runtime-actions';

type Props = {
  runtime: RuntimeDto;
  /** Without a connection the last known status may be wrong. */
  isKnown: boolean;
};

export const RuntimeRow: React.FC<Props> = (props) => {
  const { runtime, isKnown } = props;
  const { kind, version } = runtime;
  const name = RUNTIME_NAMES[kind];
  const t = useMessages('machinesPage');

  return (
    <Item role='listitem' size='sm' className='flex-nowrap gap-x-4!'>
      <ItemMedia
        className={`h-7 w-9 translate-y-0! self-start! [&>svg]:size-4.5 ${isKnown ? '' : 'opacity-50'}`}
      >
        <RuntimeLogo kind={kind} />
      </ItemMedia>
      <div className='flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-0.5'>
        <ItemContent className='min-h-7 min-w-min! flex-1! justify-center'>
          <ItemTitle
            className={`flex-wrap items-baseline gap-x-2 gap-y-0 whitespace-nowrap ${isKnown ? '' : 'text-muted-foreground'}`}
          >
            {name}
            <span className='text-[13px] text-muted-foreground tabular-nums'>
              {version ?? t('runtimeNotInstalled')}
            </span>
          </ItemTitle>
        </ItemContent>
        {isKnown && (
          <ItemActions className='flex-wrap'>
            <RuntimeActions runtime={runtime} />
          </ItemActions>
        )}
      </div>
    </Item>
  );
};
