import type React from 'react';

import { ItemMedia } from '@murr/ui/primitives/item';

type Props = {
  children: React.ReactNode;
};

export const MachineTile: React.FC<Props> = (props) => {
  const { children } = props;

  return (
    <ItemMedia className='relative size-9 translate-y-0! self-center! rounded-md bg-control text-muted-foreground [&>svg]:size-4.5'>
      {children}
    </ItemMedia>
  );
};
