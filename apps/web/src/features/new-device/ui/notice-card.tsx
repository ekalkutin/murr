import type React from 'react';

import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from '@murr/ui/primitives/card';

type Props = {
  title: string;
  description: string;
  children: React.ReactNode;
};

export const NoticeCard: React.FC<Props> = (props) => {
  const { title, description, children } = props;

  return (
    <Card
      role='status'
      className='fixed inset-x-4 top-14 z-40 animate-in bg-popover shadow-lg duration-300 fade-in slide-in-from-top-4 sm:left-auto sm:w-88'
    >
      <CardContent className='grid gap-4'>
        <div className='grid gap-1'>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <div className='flex flex-wrap gap-2'>{children}</div>
      </CardContent>
    </Card>
  );
};
