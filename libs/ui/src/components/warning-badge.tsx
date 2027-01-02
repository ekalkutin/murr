import type React from 'react';

import { Badge } from '@murr/ui/primitives/badge';

type Props = {
  children: React.ReactNode;
};

export const WarningBadge: React.FC<Props> = (props) => {
  const { children } = props;

  return (
    <Badge className='h-5.5 bg-warning-surface text-[13px] text-warning-text'>
      {children}
    </Badge>
  );
};
