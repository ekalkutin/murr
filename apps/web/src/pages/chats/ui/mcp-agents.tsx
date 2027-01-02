import type React from 'react';
import { useId, useState } from 'react';

import type {
  ChatsErrorCode,
  McpServerDto,
} from '@murr/contracts/daemon/chats';
import { Notice } from '@murr/ui/components/notice';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemTitle,
} from '@murr/ui/primitives/item';
import { Switch } from '@murr/ui/primitives/switch';

import { useMessages } from '../../../shared/i18n';
import { AgentAvatar } from '../../../shared/ui';
import { useChats } from '../model/use-chats';
import type { McpServers } from '../model/use-mcp-servers';

import { useMcpReason } from './use-mcp-reason';

type Props = {
  machineId: string;
  server: McpServerDto;
  isOnline: boolean;
  onAllow: McpServers['allow'];
};

export const McpAgents: React.FC<Props> = (props) => {
  const { machineId, server, isOnline, onAllow } = props;
  const { agents } = useChats();
  const t = useMessages('agentMcp');
  const reasonOf = useMcpReason();
  const id = useId();
  const [changing, setChanging] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<ChatsErrorCode | null>(null);

  const allow = async (agentId: string, isAllowed: boolean) => {
    setChanging(agentId);
    setRefusal(await onAllow(server, agentId, isAllowed));
    setChanging(null);
  };

  return (
    <section aria-labelledby={id} className='flex flex-col gap-2'>
      <h3 id={id} className='text-sm/5 font-medium'>
        {t('agents')}
      </h3>
      <ItemGroup>
        {agents
          .filter(({ machine }) => machine?.id === machineId)
          .map((agent) => {
            const isAllowed = server.agentIds.includes(agent.id);

            return (
              <Item
                key={agent.id}
                role='listitem'
                className='flex-nowrap'
                render={<label />}
              >
                <ItemContent>
                  <ItemTitle className='items-center gap-2.5'>
                    <AgentAvatar avatar={agent.avatar} className='size-6' />
                    {agent.name}
                  </ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Switch
                    checked={changing === agent.id ? !isAllowed : isAllowed}
                    disabled={!isOnline || changing !== null}
                    onCheckedChange={(next) => void allow(agent.id, next)}
                  />
                </ItemActions>
              </Item>
            );
          })}
      </ItemGroup>
      {refusal ? (
        <Notice variant='destructive'>
          {t('notSaved', { reason: reasonOf(refusal) })}
        </Notice>
      ) : (
        <p className='text-[13px]/4.5 text-muted-foreground'>
          {t('agentsHint')}
        </p>
      )}
    </section>
  );
};
