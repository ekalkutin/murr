import type React from 'react';
import { useState } from 'react';

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@murr/ui/primitives/combobox';

import { AgentAvatar, type Agent } from '../../../../entities/agent';
import { useMessages } from '../../../../shared/i18n';
import dockStyles from '../agent-dock.module.css';

import styles from './screen-ask.module.css';
import { SwapLabel } from './swap-label';

type Props = {
  agents: Agent[];
  agent: Agent;
  onChange: (agentId: string) => void;
};

export const AgentSelect: React.FC<Props> = (props) => {
  const { agents, agent, onChange } = props;
  const t = useMessages('agentDock');
  const [firstAgentId] = useState(agent.id);
  const [changed, setChanged] = useState(false);
  if (!changed && agent.id !== firstAgentId) setChanged(true);

  return (
    <Combobox
      items={agents}
      value={agent}
      itemToStringLabel={({ name }: Agent) => name}
      onValueChange={(next) => next && onChange(next.id)}
    >
      <ComboboxTrigger
        aria-label={t('agent')}
        className={`${styles.agent} ${dockStyles.round} flex h-8 max-w-full items-center gap-1.5 rounded-full bg-(--dock-hover) pr-2 pl-1 text-[13px] font-semibold hover:bg-(--dock-control-hover)`}
      >
        <span
          key={agent.id}
          data-entering={changed ? '' : undefined}
          className={`${styles.face} flex`}
        >
          <AgentAvatar agent={agent} size={24} />
        </span>
        <SwapLabel text={agent.name} />
      </ComboboxTrigger>
      <ComboboxContent
        sideOffset={4}
        className='w-60 min-w-0 rounded-[14px] bg-(--dock-menu) p-1.5 *:data-[slot=input-group]:m-0 *:data-[slot=input-group]:rounded-[10px] *:data-[slot=input-group]:border-0 *:data-[slot=input-group]:bg-(--dock-hover)! *:data-[slot=input-group]:ring-0! [&_input]:outline-none!'
      >
        <ComboboxInput
          showTrigger={false}
          placeholder={t('search')}
          aria-label={t('search')}
        />
        <ComboboxEmpty className='text-[13px]'>{t('noAgents')}</ComboboxEmpty>
        <ComboboxList className='mt-1.5 max-h-80 p-0'>
          {(option: Agent) => (
            <ComboboxItem
              key={option.id}
              value={option}
              className='h-8 rounded-[10px] px-2.5 text-[15px] data-highlighted:bg-(--dock-hover)'
            >
              <AgentAvatar agent={option} size={18} />
              {option.name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
