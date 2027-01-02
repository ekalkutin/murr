import { PlusIcon } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { mcpServerState } from '../model/mcp-server-state';
import type { McpServers } from '../model/use-mcp-servers';

import { McpStateNote } from './mcp-state-note';
import { SplitViewRow } from './split-view-row';

type Props = {
  machineName: string;
  mcp: McpServers;
  openId: string | null;
  isOnline: boolean;
  onOpen: (serverId: string) => void;
  onAdd: () => void;
};

export const McpList: React.FC<Props> = (props) => {
  const { machineName, mcp, openId, isOnline, onOpen, onAdd } = props;
  const t = useMessages('agentMcp');
  const title = t('list', { machine: machineName });

  return (
    <nav aria-label={title} className='flex h-full flex-col'>
      <div className='min-h-0 flex-1 overflow-y-auto p-1'>
        <h2 className='truncate px-2 text-[13px]/7 font-medium text-muted-foreground'>
          {title}
        </h2>
        <ul className='flex flex-col gap-0.5'>
          {mcp.servers?.map((server) => (
            <li key={server.id}>
              <SplitViewRow
                title={server.name}
                isOpen={server.id === openId}
                onOpen={() => onOpen(server.id)}
              >
                <McpStateNote
                  state={mcpServerState(server, mcp.answerOf(server))}
                  className='shrink-0 text-[13px]'
                />
              </SplitViewRow>
            </li>
          ))}
        </ul>
        <p className='px-2 pt-3 pb-2 text-[13px]/4.5 text-muted-foreground'>
          {t('ownServersNote')}
        </p>
      </div>
      <footer className='flex h-12 shrink-0 items-center border-t border-input px-px pointer-coarse:h-14'>
        <Button variant='ghost' size='sm' disabled={!isOnline} onClick={onAdd}>
          <PlusIcon />
          {t('add')}
        </Button>
      </footer>
    </nav>
  );
};
