import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { NightScene } from '@murr/ui/brand';
import { Button } from '@murr/ui/primitives/button';
import { Skeleton } from '@murr/ui/primitives/skeleton';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';
import { PagePanel } from '../../../shared/ui';
import type { ChatAgent, ChatsSource } from '../model/chats-source';
import { useSelection } from '../model/use-selection';

import { ChatSkeleton } from './chat-skeleton';
import { ChatsHeader } from './chats-header';
import { ChatsProvider } from './chats-provider';
import { ChatsScreen } from './chats-screen';
import { ScreenState } from './screen-state';

type Props = {
  source: ChatsSource;
  headerActions?: React.ReactNode;
};

const SKELETON_ROWS = [1, 2, 3];

export const ChatsLoader: React.FC<Props> = (props) => {
  const { source, headerActions } = props;
  const t = useMessages('chats');
  const selection = useSelection();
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
        <ChatsScreen selection={selection} headerActions={headerActions} />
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
          className='flex w-full flex-col gap-1 border-input p-1 md:w-70 md:border-r'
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
        <div className='hidden flex-1 md:flex'>
          <ChatSkeleton />
        </div>
      </div>
    );
  };

  return (
    <React.Fragment>
      <title>{pageTitle(t('title'))}</title>
      <ChatsHeader title={t('title')} actions={headerActions} />
      <PagePanel>{renderState()}</PagePanel>
    </React.Fragment>
  );
};
