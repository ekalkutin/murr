import { PlusIcon } from 'lucide-react';
import type React from 'react';
import { Link } from 'react-router';

import type { AgentDto } from '@murr/contracts/server/agents';
import { Notice } from '@murr/ui/components/notice';
import { Item, ItemGroup } from '@murr/ui/primitives/item';

import { useGetMachinesQuery } from '../../../entities/machine';
import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';

import { AgentRow } from './agent-row';

type Props = {
  agents: AgentDto[];
  isStale: boolean;
};

export const AgentList: React.FC<Props> = (props) => {
  const { agents, isStale } = props;
  const { data: machines } = useGetMachinesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const t = useMessages('agentsPage');

  return (
    <div className='overflow-y-auto px-4 py-6 select-none md:px-6'>
      {isStale && (
        <Notice variant='destructive' className='mx-auto mb-4 max-w-180'>
          {t('refreshFailed')}
        </Notice>
      )}
      <ItemGroup className='mx-auto max-w-180 overflow-hidden'>
        {agents.map((agent) => (
          <AgentRow key={agent.id} agent={agent} machines={machines} />
        ))}
        <Item role='listitem' className='p-0!'>
          <Link
            to={Routes.NewAgent}
            className='-mx-4 flex flex-1 items-center gap-4 px-4 py-2.5 text-[15px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:-outline-offset-2'
          >
            <span className='grid size-11 place-items-center rounded-full bg-control'>
              <PlusIcon className='size-4.5' />
            </span>
            {t('create')}
          </Link>
        </Item>
      </ItemGroup>
    </div>
  );
};
