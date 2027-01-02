import { UnplugIcon } from 'lucide-react';
import React, { useState } from 'react';
import { useMatch } from 'react-router';

import { Button } from '@murr/ui/primitives/button';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@murr/ui/primitives/resizable';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';
import { PagePanel } from '../../../shared/ui';
import {
  PANEL_BESIDE_LIST,
  useMediaQuery,
  WIDE_SCREEN,
} from '../lib/use-media-query';
import { allChats, ListedStatus } from '../model/all-chats';
import { ConnectionStatus } from '../model/chats-source';
import { initialMachineChats } from '../model/machine-chats';
import type { OpenChats } from '../model/open-chats';
import {
  PanelWidth,
  readPanelWidth,
  writePanelWidth,
} from '../model/panel-width';
import { useChats } from '../model/use-chats';
import type { ChatSelection } from '../model/use-selection';

import { AgentList } from './agent-list';
import { AllChatsPitch, AllChatsSampleBoard } from './all-chats-empty';
import { AllChatsHeader } from './all-chats-header';
import { AllChatsList } from './all-chats-list';
import { AllChatsSkeleton } from './all-chats-skeleton';
import { ChatPanel } from './chat-panel';
import { NewChatForm } from './new-chat-form';
import { ScreenState } from './screen-state';
import { SidePanel } from './side-panel';
import { StartedChat } from './started-chat';

const LIST_MIN_WIDTH = 320;

type Props = {
  selection: ChatSelection;
  openChats: OpenChats;
  headerActions?: React.ReactNode;
};

export const AllChats: React.FC<Props> = (props) => {
  const { selection, openChats, headerActions } = props;
  const { agents, machines, reconnect } = useChats();
  const t = useMessages('chats');
  const isWide = useMediaQuery(WIDE_SCREEN);
  const isBesideList = useMediaQuery(PANEL_BESIDE_LIST);
  const open = useMatch(Routes.ChatInAllChats)?.params;
  const [startedId, setStartedId] = useState<string | null>(null);
  const [pickedId, setPickedId] = useState(openChats.lastAgentId);
  const picked = agents.find(({ id }) => id === pickedId) ?? agents[0];
  const chats = allChats(agents, machines);
  const started = chats.find(({ id }) => id === startedId);
  const agentMachines = [
    ...new Map(
      agents.flatMap(({ machine }) => (machine ? [[machine.id, machine]] : [])),
    ).values(),
  ].map((machine) => ({
    machine,
    state: machines[machine.id] ?? initialMachineChats,
  }));
  const offline = agentMachines.filter(
    ({ state }) => state.connection.status === ConnectionStatus.Offline,
  );
  // The composer tells about the machine of its agent itself.
  const otherOffline = offline.filter(
    ({ machine }) => machine.id !== picked?.machine?.id,
  );
  const unsupported = agentMachines.filter(({ state }) => state.isUnsupported);
  const isLoading = agentMachines.some(
    ({ state }) =>
      !state.isLoaded &&
      !state.isUnsupported &&
      state.connection.status !== ConnectionStatus.Offline,
  );
  const isEmpty =
    !chats.length && !isLoading && !offline.length && !unsupported.length;

  const openAgent = agents.find(({ id }) => id === open?.agentId);
  const openChat = chats.find(
    ({ id, agent }) => id === open?.chatId && agent.id === open.agentId,
  );

  const renderPanel = (chatId: string) => {
    if (openAgent?.machine)
      return (
        <ChatPanel
          agent={openAgent}
          machine={openAgent.machine}
          state={machines[openAgent.machine.id] ?? initialMachineChats}
          chatId={chatId}
          chat={openChat}
        />
      );
    const title = openAgent ? openAgent.name : t('allChats');
    return (
      <SidePanel chatId={chatId} label={title} title={title}>
        {openAgent ? (
          <ScreenState title={t('noMachineTitle')}>
            {t('noMachineText')}
          </ScreenState>
        ) : (
          <ScreenState title={t('notFoundTitle')}>
            {t('agentOfChatNotFound')}
          </ScreenState>
        )}
      </SidePanel>
    );
  };
  const panel = open?.chatId && renderPanel(open.chatId);

  const list = (
    <div className='h-full overflow-y-auto px-3 pb-8 md:px-6'>
      <div
        className={`mx-auto flex w-full max-w-xl flex-col ${isEmpty ? 'min-h-full' : ''}`}
      >
        {isEmpty && <AllChatsPitch />}
        <div
          className={`bg-background pt-3 pb-2 ${isEmpty ? '' : 'sticky top-0 z-3'}`}
        >
          {picked && (
            <NewChatForm
              agent={picked}
              onAgentChange={({ id }) => setPickedId(id)}
              onStart={setStartedId}
              takesFocus={!panel}
            />
          )}
        </div>
        <div aria-live='polite' className={started ? 'mb-2' : ''}>
          {started && started.status !== ListedStatus.NotSent && (
            <StartedChat
              key={started.id}
              chat={started}
              onDismiss={() => setStartedId(null)}
            />
          )}
        </div>
        {otherOffline.map(({ machine }) => (
          <div
            key={machine.id}
            className='mb-2 flex items-center gap-3 px-2 text-sm text-muted-foreground'
          >
            <UnplugIcon aria-hidden className='size-4 shrink-0' />
            <span className='min-w-0 flex-1'>
              {t('offlineTitle', { machine: machine.name })}
            </span>
            <Button
              variant='ghost'
              size='sm'
              onClick={() => reconnect(machine.id)}
            >
              {t('retry')}
            </Button>
          </div>
        ))}
        {unsupported.map(({ machine }) => (
          <p
            key={machine.id}
            className='mb-2 px-2 text-sm text-muted-foreground'
          >
            {t('unsupportedText', { machine: machine.name })}
          </p>
        ))}
        <AllChatsList
          chats={chats}
          selectedId={openChat?.id ?? null}
          startedId={startedId}
        />
        {isLoading && <AllChatsSkeleton />}
        {isEmpty && <AllChatsSampleBoard agents={agents} />}
      </div>
    </div>
  );

  return (
    <React.Fragment>
      <title>{pageTitle(t('allChats'))}</title>
      <AllChatsHeader actions={headerActions} />
      <PagePanel>
        <div className='flex min-h-0 flex-1'>
          {isWide && (
            <aside className='w-70 shrink-0 border-r border-input'>
              <AgentList
                selection={selection}
                openChats={openChats}
                highlightedId={openChats.lastAgentId}
              />
            </aside>
          )}
          {isBesideList ? (
            <ResizablePanelGroup className='min-w-0 flex-1'>
              <ResizablePanel id='list' minSize={LIST_MIN_WIDTH}>
                {list}
              </ResizablePanel>
              {panel && (
                <React.Fragment>
                  <ResizableHandle
                    aria-label={t('resizePanel')}
                    className='bg-input'
                  />
                  <ResizablePanel
                    id='chat'
                    minSize={PanelWidth.Min}
                    defaultSize={readPanelWidth()}
                    groupResizeBehavior='preserve-pixel-size'
                    onResize={({ inPixels }) => writePanelWidth(inPixels)}
                  >
                    {panel}
                  </ResizablePanel>
                </React.Fragment>
              )}
            </ResizablePanelGroup>
          ) : (
            <div className='relative min-w-0 flex-1'>
              <div className={`h-full ${panel ? 'invisible' : ''}`}>{list}</div>
              {panel && <div className='absolute inset-0'>{panel}</div>}
            </div>
          )}
        </div>
      </PagePanel>
    </React.Fragment>
  );
};
