import { PlusIcon } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import { generatePath, useMatch, useNavigate } from 'react-router';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';
import { LinkStatus } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import type { ChatAgent } from '../model/chats-source';
import { isOnline, type MachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';
import { useMcpServers } from '../model/use-mcp-servers';

import { LinkNotice } from './link-notice';
import { McpDetails } from './mcp-details';
import { McpForm } from './mcp-form';
import { McpList } from './mcp-list';
import { OfflineState } from './offline-state';
import { ScreenState } from './screen-state';
import { SplitView } from './split-view';
import { SplitViewSkeleton } from './split-view-skeleton';
import { useMcpReason } from './use-mcp-reason';

type Props = {
  agent: ChatAgent;
  machine: NonNullable<ChatAgent['machine']>;
  state: MachineChats;
};

const NEW = 'new';

/** The servers of the machine, opened from one of its agents. */
export const AgentMcp: React.FC<Props> = (props) => {
  const { agent, machine, state } = props;
  const { link } = state;
  const { reconnect } = useChats();
  const navigate = useNavigate();
  const item = useMatch(Routes.AgentMcp)?.params.item ?? null;
  const t = useMessages('agentMcp');
  const chats = useMessages('chats');
  const reasonOf = useMcpReason();
  const isConnected = isOnline(state);
  const mcp = useMcpServers(machine.id, isConnected);
  const [editedId, setEditedId] = useState<string | null>(null);
  const { servers, failure } = mcp;

  const open = (next: string | null, options?: { replace: boolean }) => {
    setEditedId(null);
    void navigate(
      generatePath(Routes.AgentMcp, { agentId: agent.id, item: next }),
      options,
    );
  };

  const renderContent = () => {
    if (link.status === LinkStatus.Offline)
      return (
        <OfflineState
          machineName={machine.name}
          failure={link.failure}
          onRetry={() => reconnect(machine.id)}
        />
      );
    if (failure === ChatsErrorCode.InvalidCommand)
      return (
        <ScreenState
          title={chats('machineOutdatedTitle', { machine: machine.name })}
        >
          {t('outdatedText')}
        </ScreenState>
      );
    if (!servers && failure)
      return (
        <ScreenState
          title={t('unavailableTitle')}
          action={<Button onClick={mcp.refresh}>{chats('retry')}</Button>}
        >
          {reasonOf(failure)}
        </ScreenState>
      );
    if (!servers) return <SplitViewSkeleton label={t('loading')} />;

    const linkNotice = isConnected ? null : (
      <LinkNotice machine={machine} link={link} />
    );
    const isAdding = item === NEW;
    const chosen = servers.find(({ id }) => id === item);
    const server = chosen ?? servers[0];
    const newServer = (
      <McpForm
        key={NEW}
        machineName={machine.name}
        server={null}
        isOnline={isConnected}
        linkNotice={linkNotice}
        onClose={() => open(null, { replace: true })}
        onSave={async (draft) => {
          const serverId = crypto.randomUUID();
          const code = await mcp.save({
            ...draft,
            serverId,
            agentIds: [agent.id],
          });
          if (!code) open(serverId, { replace: true });
          return code;
        }}
      />
    );
    if (!server)
      return isAdding ? (
        newServer
      ) : (
        <ScreenState
          title={t('emptyTitle')}
          action={
            <Button disabled={!isConnected} onClick={() => open(NEW)}>
              <PlusIcon data-icon='inline-start' />
              {t('add')}
            </Button>
          }
        >
          {t('emptyText')} {t('ownServersNote')}
        </ScreenState>
      );

    const renderServer = () =>
      editedId === server.id ? (
        <McpForm
          key={`edit ${server.id}`}
          machineName={machine.name}
          server={server}
          isOnline={isConnected}
          linkNotice={linkNotice}
          onClose={() => setEditedId(null)}
          onSave={async (draft) => {
            const code = await mcp.save({
              ...draft,
              serverId: server.id,
              agentIds: server.agentIds,
            });
            if (!code) setEditedId(null);
            return code;
          }}
        />
      ) : (
        <McpDetails
          key={server.id}
          machine={machine}
          agentId={agent.id}
          server={server}
          mcp={mcp}
          isOnline={isConnected}
          linkNotice={linkNotice}
          onBack={() => open(null, { replace: true })}
          onEdit={() => {
            open(server.id, { replace: true });
            setEditedId(server.id);
          }}
          onOpen={(serverId) => open(serverId, { replace: true })}
        />
      );

    return (
      <SplitView
        isItemOpen={isAdding || chosen !== undefined}
        list={
          <McpList
            machineName={machine.name}
            mcp={mcp}
            openId={isAdding ? null : server.id}
            isOnline={isConnected}
            onOpen={open}
            onAdd={() => open(NEW)}
          />
        }
      >
        {isAdding ? newServer : renderServer()}
      </SplitView>
    );
  };

  return (
    <div className='@container flex min-h-0 flex-1 flex-col'>
      {renderContent()}
    </div>
  );
};
