import type React from 'react';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';
import { LinkStatus } from '@murr/link/client';
import { Notice } from '@murr/ui/components/notice';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import type { ChatAgent } from '../model/chats-source';
import { isOnline, type MachineChats } from '../model/machine-chats';
import { MemoryAction, useAgentMemory } from '../model/use-agent-memory';
import { useChats } from '../model/use-chats';

import { LeaveMemoryGuard } from './leave-memory-guard';
import { useLinkFailureTexts } from './link-failure-text';
import { MemoryEditor } from './memory-editor';
import { MemoryFiles } from './memory-files';
import { MemorySkeleton } from './memory-skeleton';
import { OfflineState } from './offline-state';
import { ScreenState } from './screen-state';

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
  const failureText = useLinkFailureTexts();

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
    if (!memory.isLoaded) return <MemorySkeleton />;
    return (
      <div className='flex min-h-0 flex-1'>
        <div
          className={`w-full shrink-0 border-input @2xl:block @2xl:w-60 @2xl:border-r ${memory.isChosen ? 'hidden' : ''}`}
        >
          <MemoryFiles
            agentName={agent.name}
            memory={memory}
            isOnline={isConnected}
          />
        </div>
        <div
          className={`min-w-0 flex-1 @2xl:block ${memory.isChosen ? '' : 'hidden'}`}
        >
          <MemoryEditor
            memory={memory}
            isOnline={isConnected}
            linkNotice={renderLinkNotice()}
          />
        </div>
      </div>
    );
  };

  const renderLinkNotice = () => {
    if (isConnected) return null;
    if (link.status !== LinkStatus.Offline)
      return (
        <p role='status' className='text-[13px] text-muted-foreground'>
          {chats(
            link.status === LinkStatus.Reconnecting
              ? 'reconnecting'
              : 'connecting',
            { machine: machine.name },
          )}
        </p>
      );
    const { title, text } = failureText(link.failure, machine.name);
    return (
      <Notice
        variant='destructive'
        action={
          <Button
            variant='ghost'
            size='sm'
            onClick={() => reconnect(machine.id)}
          >
            {chats('retry')}
          </Button>
        }
      >
        {title}. {text}
      </Notice>
    );
  };

  return (
    <div className='@container flex min-h-0 flex-1 flex-col'>
      {renderContent()}
      <LeaveMemoryGuard hasUnsaved={memory.hasUnsaved} />
    </div>
  );
};
