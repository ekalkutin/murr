import { cn } from 'cn';
import type React from 'react';

import { ContextMenuContent } from '@murr/ui/primitives/context-menu';
import { DropdownMenuContent } from '@murr/ui/primitives/dropdown-menu';

import styles from './frosted-menu.module.css';

type DropdownProps = Omit<
  React.ComponentProps<typeof DropdownMenuContent>,
  'className'
> & { className?: string };

type ContextProps = Omit<
  React.ComponentProps<typeof ContextMenuContent>,
  'className'
> & { className?: string };

export const FrostedDropdownMenuContent: React.FC<DropdownProps> = (props) => {
  const { className, ...rest } = props;

  return (
    <DropdownMenuContent className={cn(styles.menu, className)} {...rest} />
  );
};

export const FrostedContextMenuContent: React.FC<ContextProps> = (props) => {
  const { className, ...rest } = props;

  return (
    <ContextMenuContent className={cn(styles.menu, className)} {...rest} />
  );
};
