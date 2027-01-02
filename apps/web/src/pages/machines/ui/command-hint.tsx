import type React from 'react';

import { CommandPopover } from './command-popover';
import { HintTrigger } from './hint-trigger';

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
      trigger={<HintTrigger>{children}</HintTrigger>}
    />
  );
};
