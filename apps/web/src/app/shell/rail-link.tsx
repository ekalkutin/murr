import type { LucideIcon } from 'lucide-react';
import type React from 'react';
import { NavLink } from 'react-router';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@murr/ui/primitives/tooltip';

import type { Route } from '../../shared/config';

type Props = {
  to: Route;
  label: string;
  icon: LucideIcon;
};

export const RailLink: React.FC<Props> = (props) => {
  const { to, label, icon: Icon } = props;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <NavLink
            to={to}
            aria-label={label}
            className='grid size-11 place-items-center rounded-md text-muted-foreground transition-colors md:size-9 pointer-coarse:size-11 hover:bg-sidebar-accent hover:text-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-foreground'
          />
        }
      >
        <Icon className='size-5' strokeWidth={1.65} />
      </TooltipTrigger>
      <TooltipContent side='right'>{label}</TooltipContent>
    </Tooltip>
  );
};
