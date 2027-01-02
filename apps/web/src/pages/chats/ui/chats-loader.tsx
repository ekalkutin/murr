import React, { useEffect, useState } from 'react';
import { Link, useMatch } from 'react-router';

import { NightScene } from '@murr/ui/brand';
import { Button } from '@murr/ui/primitives/button';
import { Skeleton } from '@murr/ui/primitives/skeleton';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';
import { PageHeader, PagePanel } from '../../../shared/ui';
import type { ChatAgent, ChatsSource } from '../model/chats-source';

import { AllChatsHeader } from './all-chats-header';
import { AllChatsSkeleton } from './all-chats-skeleton';
import { ChatSkeleton } from './chat-skeleton';
import { ChatsProvider } from './chats-provider';
import { ChatsView } from './chats-view';
import { ScreenState } from './screen-state';

type Props = {
  source: ChatsSource;
  headerActions?: React.ReactNode;
};

const SKELETON_ROWS = [1, 2, 3];

export const ChatsLoader: React.FC<Props> = (props) => {
  const { source, headerActions } = props;
  const t = useMessages('chats');
  const isAllChats = useMatch(`${Routes.AllChats}/*`) !== null;
  const title = isAllChats ? t('allChats') : t('title');
  const [agents, setAgents] = useState<ChatAgent[]>();
  const [hasFailed, setHasFailed] = useState(false);

  const [attempt, setAttempt] = useState(1);

  useEffect(() => {
    let isCurrent = true;
    source.loadAgents().then(
      (loaded) => isCurrent && setAgents(loaded),
      () => isCurrent && setHasFailed(true),
    );
    return () => {
      isCurrent = false;
    };
  }, [source, attempt]);

  const retry = () => {
    setHasFailed(false);
    setAttempt(attempt + 1);
  };

  if (agents?.length)
    return (
      <ChatsProvider source={source} agents={agents}>
        <ChatsView headerActions={headerActions} />
      </ChatsProvider>
    );

  const renderState = () => {
    if (hasFailed)
      return (
        <ScreenState
          title={t('loadFailedTitle')}
          action={<Button onClick={retry}>{t('retry')}</Button>}
        >
          {t('loadFailedText')}
        </ScreenState>
      );
    if (agents)
      return (
        <ScreenState
          media={
            <NightScene
              className='h-56 w-full max-w-md overflow-hidden rounded-3xl'
              label={t('scene')}
              pose='idle'
            />
          }
          title={t('noAgentsTitle')}
          action={
            <Button nativeButton={false} render={<Link to={Routes.NewAgent} />}>
              {t('createAgent')}
            </Button>
          }
        >
          {t('noAgentsText')}
        </ScreenState>
      );
    return (
      <div className='flex min-h-0 flex-1'>
        <div
          aria-hidden
          className={`w-full shrink-0 flex-col gap-1 border-input p-1 md:flex md:w-70 md:border-r ${isAllChats ? 'hidden' : 'flex'}`}
        >
          {SKELETON_ROWS.map((row) => (
            <div key={row} className='flex h-15.5 items-center gap-2 p-2'>
              <Skeleton className='bg-control-active size-11.5 rounded-full' />
              <div className='flex flex-1 flex-col gap-2'>
                <Skeleton className='bg-control-active h-4 w-1/2' />
                <Skeleton className='bg-control-active h-3.5 w-4/5' />
              </div>
            </div>
          ))}
        </div>
        {isAllChats ? (
          <div className='mx-auto w-full max-w-xl px-3 pt-3'>
            <Skeleton className='bg-control-active mb-2 h-12 rounded-composer' />
            <AllChatsSkeleton />
          </div>
        ) : (
          <div className='hidden flex-1 md:flex'>
            <ChatSkeleton />
          </div>
        )}
      </div>
    );
  };

  return (
    <React.Fragment>
      <title>{pageTitle(title)}</title>
      {isAllChats ? (
        <AllChatsHeader actions={headerActions} />
      ) : (
        <PageHeader>
          <h1 className='truncate text-sm font-medium'>{title}</h1>
          {headerActions}
        </PageHeader>
      )}
      <PagePanel>{renderState()}</PagePanel>
    </React.Fragment>
  );
};
