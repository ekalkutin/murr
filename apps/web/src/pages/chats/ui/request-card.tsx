import type { LucideIcon } from 'lucide-react';
import type React from 'react';

type CardProps = {
  icon: LucideIcon;
  children: React.ReactNode;
};

/** Something the agent waits for. */
export const RequestCard: React.FC<CardProps> = (props) => {
  const { icon: Icon, children } = props;

  return (
    <div className='flex w-chat-card animate-chat-entry gap-2 rounded-chat-bubble bg-chat-agent p-4'>
      <span
        aria-hidden
        className='grid h-5 w-5 shrink-0 place-items-center text-chat-accent-text'
      >
        <Icon className='size-4.5' />
      </span>
      <div className='min-w-0 flex-1'>{children}</div>
    </div>
  );
};

type RecordProps = {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
};

/** What is left of a card after it is closed. */
export const RequestRecord: React.FC<RecordProps> = (props) => {
  const { icon: Icon, title, children } = props;

  return (
    <div className='flex max-w-chat-card gap-2 px-3 text-[13px]/5 text-muted-foreground'>
      <Icon aria-hidden className='mt-0.5 size-4 shrink-0' />
      <div className='min-w-0 flex-1'>
        <p className='text-description'>{title}</p>
        {children}
      </div>
    </div>
  );
};
