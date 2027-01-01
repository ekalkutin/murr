import type React from 'react';

type Props = {
  children?: React.ReactNode;
};

/** Takes the free end of the top row of the workspace grid. */
export const PageHeader: React.FC<Props> = (props) => {
  const { children } = props;

  return (
    <header className='col-start-[-2] row-start-1 flex min-w-0 items-center justify-between gap-3 pt-0.5 pr-3 pl-4.25'>
      {children}
    </header>
  );
};
