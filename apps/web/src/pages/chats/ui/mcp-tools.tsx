import { ChevronRightIcon } from 'lucide-react';
import type React from 'react';

import type { McpToolDto } from '@murr/contracts/daemon/chats';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@murr/ui/primitives/collapsible';

import { useMessages } from '../../../shared/i18n';
import { revealHidden } from '../lib/reveal-hidden';

type Props = {
  tools: McpToolDto[];
};

export const McpTools: React.FC<Props> = (props) => {
  const { tools } = props;
  const t = useMessages('agentMcp');

  if (!tools.length)
    return (
      <p className='text-[15px]/5.5 text-muted-foreground'>{t('noTools')}</p>
    );
  return (
    <Collapsible>
      <CollapsibleTrigger className='group flex h-8 items-center gap-1.5 rounded-md text-sm/5 font-medium pointer-coarse:h-11'>
        <ChevronRightIcon
          aria-hidden
          className='size-4 text-muted-foreground transition-transform duration-fast group-data-panel-open:rotate-90'
        />
        {t('tools', { count: tools.length })}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className='flex flex-col gap-3 pt-1 pl-5.5'>
          {tools.map(({ name, description }) => (
            <li key={name} className='wrap-anywhere'>
              <p className='font-mono text-[13px]/5'>{revealHidden(name)}</p>
              {description && (
                <p className='line-clamp-3 max-w-prose text-[13px]/5 text-muted-foreground'>
                  {revealHidden(description)}
                </p>
              )}
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
};
