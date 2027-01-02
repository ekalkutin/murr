import { ArrowLeftIcon } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { AgentAvatar, PageHeader } from '../../../shared/ui';
import type { ChatAgent } from '../model/chats-source';

type Props = {
  agent?: ChatAgent;
  title: string;
  actions?: React.ReactNode;
};

export const ChatsHeader: React.FC<Props> = (props) => {
  const { agent, title, actions } = props;
  const t = useMessages('chats');

  return (
    <PageHeader>
      <div className='flex min-w-0 items-center gap-2 text-sm'>
        {agent && (
          <React.Fragment>
            <Button
              variant='ghost'
              size='icon-sm'
              className='-ml-2 md:hidden'
              aria-label={t('backToList')}
              nativeButton={false}
              render={<Link to={Routes.Chats} />}
            >
              <ArrowLeftIcon />
            </Button>
            <AgentAvatar avatar={agent.avatar} className='size-5' />
            <span className='max-w-1/2 shrink-0 truncate font-medium'>
              {agent.name}
            </span>
            <span aria-hidden className='text-muted-foreground'>
              ·
            </span>
          </React.Fragment>
        )}
        <h1
          className={`truncate ${agent ? 'text-muted-foreground' : 'font-medium'}`}
        >
          {title}
        </h1>
      </div>
      {actions}
    </PageHeader>
  );
};
