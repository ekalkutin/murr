import type React from 'react';

type Props = {
  children?: React.ReactNode;
};

export const PagePanel: React.FC<Props> = (props) => {
  const { children } = props;

  return (
    <div className='col-span-full row-start-2 -mt-px flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-background'>
      {children}
    </div>
  );
};
