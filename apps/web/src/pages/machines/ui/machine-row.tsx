import { MonitorIcon } from 'lucide-react';
import type React from 'react';

import {
  MachineStatus,
  MachineUpdateStatus,
  type MachineDto,
} from '@murr/contracts/server/machines';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from '@murr/ui/primitives/item';

import { MachineMenu } from './machine-menu';
import { MachineStatusText } from './machine-status-text';
import { MachineTile } from './machine-tile';

type Props = {
  machine: MachineDto;
  isStale: boolean;
};

export const MachineRow: React.FC<Props> = (props) => {
  const { machine, isStale } = props;

  const dotColor = () => {
    if (isStale) return 'bg-muted-foreground';
    if (machine.updateStatus === MachineUpdateStatus.Updating)
      return 'bg-warning';
    if (machine.status === MachineStatus.Online) return 'bg-success';
    return 'bg-muted-foreground';
  };

  return (
    <Item role='listitem' className='flex-nowrap'>
      <MachineTile>
        <MonitorIcon />
        <span
          aria-hidden
          className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-background ${dotColor()}`}
        />
      </MachineTile>
      <ItemContent className='flex-1!'>
        <ItemTitle>
          <span className='font-medium'>{machine.name}</span>
        </ItemTitle>
        <ItemDescription className='flex-wrap gap-x-2! gap-y-0! text-[13px]'>
          <MachineStatusText machine={machine} isStale={isStale} />
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <span className='text-[13px] text-muted-foreground tabular-nums'>
          {machine.version}
        </span>
        <MachineMenu machine={machine} />
      </ItemActions>
    </Item>
  );
};
