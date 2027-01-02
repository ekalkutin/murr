import React from 'react';

import {
  MachineStatus,
  type MachineDto,
} from '@murr/contracts/server/machines';
import {
  Collapsible,
  CollapsibleContent,
} from '@murr/ui/primitives/collapsible';
import { ItemGroup } from '@murr/ui/primitives/item';
import { Separator } from '@murr/ui/primitives/separator';

import { useMessages } from '../../../shared/i18n';
import { useExpanded } from '../lib/use-expanded';

import { MachineFooter } from './machine-footer';
import { MachineRow } from './machine-row';
import { RuntimeRow } from './runtime-row';

type Props = {
  machine: MachineDto;
  isStale: boolean;
};

export const MachineCard: React.FC<Props> = (props) => {
  const { machine, isStale } = props;
  const { id, name, runtimes, status } = machine;
  const [isExpanded, setIsExpanded] = useExpanded(id);
  const t = useMessages('machinesPage');
  const isConnected = !isStale && status === MachineStatus.Online;

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <ItemGroup role='group' aria-label={name}>
        <MachineRow
          machine={machine}
          isStale={isStale}
          isConnected={isConnected}
          isExpanded={isExpanded}
        />
        <CollapsibleContent className='-mx-4 h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-slow ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none'>
          <div className='px-4'>
            {runtimes.length > 0 && (
              <React.Fragment>
                <Separator />
                <div
                  role='list'
                  aria-label={t('runtimes', { name })}
                  className='py-1'
                >
                  {runtimes.map((runtime) => (
                    <RuntimeRow
                      key={runtime.id}
                      runtime={runtime}
                      isKnown={isConnected}
                    />
                  ))}
                </div>
              </React.Fragment>
            )}
            <Separator />
            <div className='py-1'>
              <MachineFooter machine={machine} />
            </div>
          </div>
        </CollapsibleContent>
      </ItemGroup>
    </Collapsible>
  );
};
