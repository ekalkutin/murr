import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import styles from './agent-dock.module.css';

type Props = Omit<React.ComponentProps<typeof Button>, 'className'> & {
  label: string;
  className?: string;
};

/** Small icon button of the dock. The label is also its tooltip. */
export const RoundButton: React.FC<Props> = (props) => {
  const { label, className = '', ...rest } = props;

  return (
    <Button
      variant='ghost'
      size='icon'
      aria-label={label}
      title={label}
      className={`${styles.round} size-7.5 rounded-full border-0 text-(--dock-muted) transition-none hover:bg-control hover:text-foreground active:translate-y-0! aria-expanded:bg-control dark:hover:bg-control ${className}`}
      {...rest}
    />
  );
};
