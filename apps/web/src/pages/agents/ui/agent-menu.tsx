import { EllipsisIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import React, { useState } from 'react';
import { generatePath, Link } from 'react-router';

import type { AgentDto } from '@murr/contracts/server/agents';
import { Button } from '@murr/ui/primitives/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';

import { DeleteAgentDialog } from './delete-agent-dialog';

type Props = {
  agent: AgentDto;
};

export const AgentMenu: React.FC<Props> = (props) => {
  const { agent } = props;
  const { id, name } = agent;
  const [isDeleting, setIsDeleting] = useState(false);
  const t = useMessages('agentsPage');

  return (
    <React.Fragment>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant='ghost'
              size='icon'
              className='text-muted-foreground'
              aria-label={t('actions', { name })}
            />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-auto min-w-40'>
          <DropdownMenuItem
            render={
              <Link to={generatePath(Routes.EditAgent, { agentId: id })} />
            }
          >
            <PencilIcon />
            {t('edit')}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant='destructive'
            onClick={() => setIsDeleting(true)}
          >
            <Trash2Icon className='text-destructive!' />
            {t('delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteAgentDialog
        agent={agent}
        isOpen={isDeleting}
        setIsOpen={setIsDeleting}
      />
    </React.Fragment>
  );
};
