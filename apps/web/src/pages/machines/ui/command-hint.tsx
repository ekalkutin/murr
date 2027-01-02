import type React from 'react';

import { CommandPopover } from './command-popover';

type Props = {
  command: string;
  children: React.ReactNode;
};

export const CommandHint: React.FC<Props> = (props) => {
  const { command, children } = props;

  return (
    <CommandPopover
      command={command}
      align='start'
      trigger={
        <button
          type='button'
          className='rounded-sm underline decoration-current/40 decoration-dotted underline-offset-4 hover:decoration-current'
        >
          {children}
        </button>
      }
    />
  );
};
