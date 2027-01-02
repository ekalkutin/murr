import { UnplugIcon } from 'lucide-react';
import React, { useId } from 'react';

import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';
import { PageHeader, PagePanel } from '../../../shared/ui';
import { allChats, ChatSection } from '../model/all-chats';
import { ConnectionStatus } from '../model/chats-source';
import { initialMachineChats } from '../model/machine-chats';
import { useChats } from '../model/use-chats';

import { AllChatsRow } from './all-chats-row';
import { AllChatsSkeleton } from './all-chats-skeleton';
import { ScreenState } from './screen-state';

const SECTION_TITLES = {
  [ChatSection.NeedsYou]: 'sectionNeedsYou',
  [ChatSection.Working]: 'sectionWorking',
  [ChatSection.Rest]: 'sectionRest',
} as const;

type Props = {
  headerActions?: React.ReactNode;
};

export const AllChats: React.FC<Props> = (props) => {
  const { headerActions } = props;
  const { agents, machines, reconnect } = useChats();
  const t = useMessages('chats');
  const headingId = useId();
  const sections = allChats(agents, machines);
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
  const unsupported = agentMachines.filter(({ state }) => state.isUnsupported);
  const isLoading = agentMachines.some(
    ({ state }) =>
      !state.isLoaded &&
      !state.isUnsupported &&
      state.connection.status !== ConnectionStatus.Offline,
  );
  const isEmpty =
    !sections.length && !isLoading && !offline.length && !unsupported.length;

  return (
    <React.Fragment>
      <title>{pageTitle(t('allChats'))}</title>
      <PageHeader>
        <h1 className='truncate text-sm font-medium'>{t('allChats')}</h1>
        {headerActions}
      </PageHeader>
      <PagePanel>
        {isEmpty ? (
          <ScreenState title={t('allChatsEmptyTitle')}>
            {t('allChatsEmptyText')}
          </ScreenState>
        ) : (
          <div className='min-h-0 flex-1 overflow-y-auto pb-8'>
            <div className='mx-auto flex w-full max-w-xl flex-col gap-4 px-3 pt-6'>
              {offline.map(({ machine }) => (
                <div
                  key={machine.id}
                  className='flex items-center gap-2 px-2 text-sm text-muted-foreground'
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
                  className='px-2 text-sm text-muted-foreground'
                >
                  {t('unsupportedText', { machine: machine.name })}
                </p>
              ))}
              <div className='grid grid-cols-[--spacing(7)_minmax(0,1fr)_auto_auto] gap-x-3 md:grid-cols-[--spacing(7)_minmax(0,1fr)_auto_auto_auto]'>
                {sections.map(({ section, chats }) => (
                  <section
                    key={section}
                    className='col-span-full mb-4 grid grid-cols-subgrid'
                    aria-labelledby={`${headingId}-${section}`}
                  >
                    <h2
                      id={`${headingId}-${section}`}
                      className='col-span-full flex gap-1.5 px-2 py-1 text-[13px] font-medium text-muted-foreground'
                    >
                      {t(SECTION_TITLES[section])}
                      <span className='font-normal tabular-nums'>
                        {chats.length}
                      </span>
                    </h2>
                    <ul className='col-span-full grid grid-cols-subgrid gap-y-0.5'>
                      {chats.map(({ agent, chat }) => (
                        <li
                          key={chat.id}
                          className='col-span-full grid grid-cols-subgrid'
                        >
                          <AllChatsRow agent={agent} chat={chat} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
            {isLoading && <AllChatsSkeleton />}
          </div>
        )}
      </PagePanel>
    </React.Fragment>
  );
};
