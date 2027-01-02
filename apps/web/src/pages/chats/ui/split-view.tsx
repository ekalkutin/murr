import type React from 'react';

type Props = {
  list: React.ReactNode;
  /** In a narrow place it takes the list away until it is closed. */
  isItemOpen: boolean;
  children: React.ReactNode;
};

/** A list of what the agent has and the chosen item. Needs a `@container` around. */
export const SplitView: React.FC<Props> = (props) => {
  const { list, isItemOpen, children } = props;

  return (
    <div className='flex min-h-0 flex-1'>
      <div
        className={`w-full shrink-0 border-input @2xl:block @2xl:w-60 @2xl:border-r ${isItemOpen ? 'hidden' : ''}`}
      >
        {list}
      </div>
      <div
        className={`min-w-0 flex-1 @2xl:block ${isItemOpen ? '' : 'hidden'}`}
      >
        {children}
      </div>
    </div>
  );
};
