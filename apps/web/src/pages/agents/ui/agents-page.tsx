import type React from 'react';
import { useSelector } from 'react-redux';

import { Button } from '@murr/ui/primitives/button';

import { AgentAvatar, selectAgents } from '../../../entities/agent';
import {
  useDockPreferences,
  useOpenDockChat,
} from '../../../features/agent-dock';
import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';

export const AgentsPage: React.FC = () => {
  const t = useMessages('agentsPage');
  const agents = useSelector(selectAgents);
  const { enabled: dockEnabled } = useDockPreferences().preferences;
  const openDockChat = useOpenDockChat();

  return (
    <div className='overflow-y-auto px-4 py-6 lg:px-6'>
      <title>{pageTitle(t('title'))}</title>
      <div className='mx-auto max-w-[60rem]'>
        <h1 className='px-1 text-[15px]/5.5 font-semibold'>{t('title')}</h1>
        <p className='mt-0.5 px-1 text-sm text-muted-foreground'>
          {t('mockNotice')}
        </p>
        <ul className='mt-4 divide-y rounded-xl border px-4'>
          {agents.map((agent) => (
            <li key={agent.id} className='flex items-center gap-3 py-3'>
              <AgentAvatar agent={agent} size={40} />
              <div className='min-w-0 flex-1'>
                <p className='truncate text-[15px]/5.5'>{agent.name}</p>
                <p className='truncate text-sm text-muted-foreground'>
                  {agent.role}
                </p>
              </div>
              {dockEnabled && (
                <Button
                  variant='outline'
                  className='rounded-md px-3 max-md:hidden pointer-coarse:h-11'
                  onClick={() => openDockChat(agent.id)}
                >
                  {t('message')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
