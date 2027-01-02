import type React from 'react';

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '@murr/ui/primitives/empty';

type Props = {
  media?: React.ReactNode;
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
};

/** Takes the place of a chat when there is nothing to show. */
export const ScreenState: React.FC<Props> = (props) => {
  const { media, title, children, action } = props;

  return (
    <Empty className='overflow-y-auto'>
      {media && <EmptyMedia className='w-full max-w-md'>{media}</EmptyMedia>}
      <EmptyHeader className='max-w-md'>
        <h2 className='text-xl/7 font-semibold'>{title}</h2>
        <EmptyDescription className='text-[15px]/5.5'>
          {children}
        </EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
};
