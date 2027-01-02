import { EllipsisIcon, NotebookPenIcon, Settings2Icon } from 'lucide-react';
import type React from 'react';
import { generatePath, Link } from 'react-router';

import { Button } from '@murr/ui/primitives/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import type { ChatAgent } from '../model/chats-source';

type Props = {
  agent: ChatAgent;
};

/** What the agent has on its machine, then its settings. */
export const AgentMenu: React.FC<Props> = (props) => {
  const { agent } = props;
  const { id: agentId, name } = agent;
  const t = useMessages('chats');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='ghost'
            size='icon-sm'
            className='text-navigation'
            aria-label={t('agentMenu', { name })}
            title={t('agentMenu', { name })}
          />
        }
      >
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto min-w-52'>
        <DropdownMenuItem
          className='pointer-coarse:min-h-10'
          render={<Link to={generatePath(Routes.AgentMemory, { agentId })} />}
        >
          <NotebookPenIcon aria-hidden />
          {t('memory')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className='pointer-coarse:min-h-10'
          render={<Link to={generatePath(Routes.EditAgent, { agentId })} />}
        >
          <Settings2Icon aria-hidden />
          {t('agentSettings')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
