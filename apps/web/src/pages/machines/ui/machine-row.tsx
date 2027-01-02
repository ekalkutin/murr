import { ChevronDownIcon, MonitorIcon } from 'lucide-react';
import type React from 'react';

import {
  MachineStatus,
  MachineUpdateStatus,
  type MachineDto,
} from '@murr/contracts/server/machines';
import { Button } from '@murr/ui/primitives/button';
import { CollapsibleTrigger } from '@murr/ui/primitives/collapsible';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from '@murr/ui/primitives/item';

import { useMessages } from '../../../shared/i18n';

import { MachineMenu } from './machine-menu';
import { MachineStatusText } from './machine-status-text';
import { RowTile } from './row-tile';
import { RuntimeLogos } from './runtime-logos';

type Props = {
  machine: MachineDto;
  isStale: boolean;
  isConnected: boolean;
  isExpanded: boolean;
};

export const MachineRow: React.FC<Props> = (props) => {
  const { machine, isStale, isConnected, isExpanded } = props;
  const { name, runtimes, version } = machine;
  const t = useMessages('machinesPage');

  const dotColor = () => {
    if (isStale) return 'bg-muted-foreground';
    if (machine.updateStatus === MachineUpdateStatus.Updating)
      return 'bg-warning';
    if (machine.status === MachineStatus.Online) return 'bg-success';
    return 'bg-muted-foreground';
  };

  return (
    <Item className='relative flex-nowrap'>
      <RowTile>
        <MonitorIcon />
        <span
          aria-hidden
          className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-background ${dotColor()}`}
        />
      </RowTile>
      <ItemContent className='flex-1!'>
        <ItemTitle className='flex-wrap items-baseline gap-x-2 gap-y-0'>
          <span className='font-medium'>{name}</span>
          <span className='text-[13px] text-muted-foreground tabular-nums'>
            {version}
          </span>
        </ItemTitle>
        <ItemDescription className='relative z-1 w-fit text-[13px]'>
          <MachineStatusText machine={machine} isStale={isStale} />
        </ItemDescription>
      </ItemContent>
      <ItemActions className='-me-2 gap-1'>
        {!isExpanded && (
          <RuntimeLogos runtimes={runtimes} isKnown={isConnected} />
        )}
        <div className='relative z-1'>
          <MachineMenu machine={machine} />
        </div>
        {runtimes.length > 0 && (
          <CollapsibleTrigger
            render={
              <Button
                variant='ghost'
                size='icon'
                className='static text-muted-foreground aria-expanded:not-hover:bg-transparent aria-expanded:not-hover:text-muted-foreground after:absolute after:-inset-x-4 after:inset-y-0 active:translate-none! [&>svg]:transition-[rotate] [&>svg]:duration-200 motion-reduce:[&>svg]:transition-none aria-[expanded=false]:[&>svg]:-rotate-90'
                aria-label={t('runtimes', { name })}
              />
            }
          >
            <ChevronDownIcon />
          </CollapsibleTrigger>
        )}
      </ItemActions>
    </Item>
  );
};
