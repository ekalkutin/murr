import type React from 'react';

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@murr/ui/primitives/combobox';
import { InputGroupButton } from '@murr/ui/primitives/input-group';

import { useMessages } from '../../../shared/i18n';
import { AgentAvatar, AvatarMotion } from '../../../shared/ui';
import type { ChatAgent } from '../model/chats-source';

type Props = {
  agents: ChatAgent[];
  agent: ChatAgent;
  onChange: (agent: ChatAgent) => void;
};

export const AgentPicker: React.FC<Props> = (props) => {
  const { agents, agent, onChange } = props;
  const t = useMessages('chats');

  return (
    <Combobox
      autoHighlight
      items={agents}
      value={agent}
      onValueChange={(next) => next && onChange(next)}
      itemToStringLabel={({ name }: ChatAgent) => name}
    >
      <ComboboxTrigger
        aria-label={t('startWith', { name: agent.name })}
        render={<InputGroupButton size='sm' />}
        className='h-7 max-w-36 gap-1.5 rounded-full pr-1.5 pl-1 text-[13px] text-muted-foreground pointer-coarse:h-9 [&>svg]:size-3.5! [&>svg]:transition-transform aria-expanded:[&>svg]:rotate-180'
      >
        <AgentAvatar
          avatar={agent.avatar}
          motion={AvatarMotion.Lively}
          className='size-5'
        />
        <span className='truncate'>{agent.name}</span>
      </ComboboxTrigger>
      <ComboboxContent className='w-60' sideOffset={12} alignOffset={-4}>
        <ComboboxInput
          showTrigger={false}
          aria-label={t('searchAgents')}
          placeholder={t('searchAgents')}
        />
        <ComboboxEmpty>{t('noAgentFound')}</ComboboxEmpty>
        <ComboboxList>
          {(option: ChatAgent) => (
            <ComboboxItem key={option.id} value={option}>
              <AgentAvatar
                avatar={option.avatar}
                motion={AvatarMotion.Lively}
                className='size-5'
              />
              <span className='truncate'>{option.name}</span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
