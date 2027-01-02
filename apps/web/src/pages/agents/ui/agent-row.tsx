import React from 'react';

import type { AgentDto } from '@murr/contracts/server/agents';
import type { MachineDto } from '@murr/contracts/server/machines';
import { WarningBadge } from '@murr/ui/components/warning-badge';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@murr/ui/primitives/item';

import { RUNTIME_NAMES } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { RuntimeLogo } from '../../../shared/ui';
import { findRuntime } from '../model/usable-runtimes';

import { AgentAvatar } from './agent-avatar';
import { AgentMenu } from './agent-menu';

type Props = {
  agent: AgentDto;
  /** `undefined` until they are loaded. */
  machines?: MachineDto[];
};

export const AgentRow: React.FC<Props> = (props) => {
  const { agent, machines = [] } = props;
  const { avatar, description, name, runtimeId } = agent;
  const t = useMessages('agentsPage');
  const place = findRuntime(machines, runtimeId);

  return (
    <Item role='listitem'>
      <ItemMedia className='translate-y-0! self-center!'>
        <AgentAvatar avatar={avatar} className='size-11' />
      </ItemMedia>
      <ItemContent className='min-w-0 flex-1!'>
        <ItemTitle>{name}</ItemTitle>
        <ItemDescription className='block! truncate'>
          {description}
        </ItemDescription>
      </ItemContent>
      <ItemActions className='max-w-2/5 min-w-0 text-[13px] text-muted-foreground'>
        {runtimeId === null && <WarningBadge>{t('noRuntime')}</WarningBadge>}
        {place && (
          <React.Fragment>
            <span
              role='img'
              aria-label={RUNTIME_NAMES[place.runtime.kind]}
              className='shrink-0 [&>svg]:size-4.5'
            >
              <RuntimeLogo kind={place.runtime.kind} />
            </span>
            <span className='truncate'>{place.machine.name}</span>
          </React.Fragment>
        )}
        <AgentMenu agent={agent} />
      </ItemActions>
    </Item>
  );
};
