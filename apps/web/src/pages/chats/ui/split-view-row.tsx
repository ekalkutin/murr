import type React from 'react';

type Props = {
  title: string;
  /** In a narrow place nothing is open next to the list. */
  isOpen: boolean;
  onOpen: () => void;
  /** Stands at the end of the row. */
  children?: React.ReactNode;
};

export const SplitViewRow: React.FC<Props> = (props) => {
  const { title, isOpen, onOpen, children } = props;

  return (
    <button
      type='button'
      aria-current={isOpen || undefined}
      onClick={onOpen}
      className={`flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left transition-colors duration-fast pointer-coarse:h-11 focus-visible:-outline-offset-1 ${isOpen ? '@2xl:bg-chat-selected @2xl:[--muted-foreground:var(--chat-selected-muted)] @max-2xl:hover:bg-control' : 'hover:bg-control'}`}
    >
      <span className='min-w-0 flex-1 truncate text-[15px]/5' title={title}>
        {title}
      </span>
      {children}
    </button>
  );
};
