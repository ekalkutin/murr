import type React from 'react';

type Props = {
  className?: string;
  children?: React.ReactNode;
};

/** Takes the free end of the top row of the shell grid. */
export const PageHeader: React.FC<Props> = (props) => {
  const { className = '', children } = props;

  return (
    <header
      className={`col-start-[-2] -col-end-1 row-start-1 flex min-w-0 items-center justify-between gap-3 pt-0.5 pr-3 pl-4.25 ${className}`}
    >
      {children}
    </header>
  );
};
