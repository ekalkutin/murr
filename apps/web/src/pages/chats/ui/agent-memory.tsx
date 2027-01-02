import type React from 'react';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';
import { LinkStatus } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import type { ChatAgent } from '../model/chats-source';
import { isOnline, type MachineChats } from '../model/machine-chats';
import { MemoryAction, useAgentMemory } from '../model/use-agent-memory';
import { useChats } from '../model/use-chats';

import { LeaveMemoryGuard } from './leave-memory-guard';
import { LinkNotice } from './link-notice';
import { MemoryEditor } from './memory-editor';
import { MemoryFiles } from './memory-files';
import { OfflineState } from './offline-state';
import { ScreenState } from './screen-state';
import { SplitView } from './split-view';
import { SplitViewSkeleton } from './split-view-skeleton';

type Props = {
  agent: ChatAgent;
  machine: NonNullable<ChatAgent['machine']>;
  state: MachineChats;
};

export const AgentMemory: React.FC<Props> = (props) => {
  const { agent, machine, state } = props;
  const { link } = state;
  const { reconnect } = useChats();
  const t = useMessages('agentMemory');
  const chats = useMessages('chats');
  const isConnected = isOnline(state);
  const memory = useAgentMemory(machine.id, agent.id, isConnected);
  const listFailure =
    memory.failure?.action === MemoryAction.List ? memory.failure : null;

  const renderContent = () => {
    if (link.status === LinkStatus.Offline && !memory.hasUnsaved)
      return (
        <OfflineState
          machineName={machine.name}
          failure={link.failure}
          onRetry={() => reconnect(machine.id)}
        />
      );
    if (listFailure?.code === ChatsErrorCode.InvalidCommand)
      return (
        <ScreenState
          title={chats('machineOutdatedTitle', { machine: machine.name })}
        >
          {t('outdatedText')}
        </ScreenState>
      );
    if (!memory.isLoaded && listFailure)
      return (
        <ScreenState
          title={t('unavailableTitle')}
          action={<Button onClick={memory.retry}>{chats('retry')}</Button>}
        >
          {t(
            listFailure.code === ChatsErrorCode.MemoryUnreadable
              ? 'memoryUnreadable'
              : 'memoryNotLoaded',
          )}
        </ScreenState>
      );
    if (!memory.isLoaded) return <SplitViewSkeleton label={t('loading')} />;
    return (
      <SplitView
        isItemOpen={memory.isChosen}
        list={
          <MemoryFiles
            agentName={agent.name}
            memory={memory}
            isOnline={isConnected}
          />
        }
      >
        <MemoryEditor
          memory={memory}
          isOnline={isConnected}
          linkNotice={
            isConnected ? null : <LinkNotice machine={machine} link={link} />
          }
        />
      </SplitView>
    );
  };

  return (
    <div className='@container flex min-h-0 flex-1 flex-col'>
      {renderContent()}
      <LeaveMemoryGuard hasUnsaved={memory.hasUnsaved} />
    </div>
  );
};
