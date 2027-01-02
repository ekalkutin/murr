import type { LucideIcon } from 'lucide-react';
import type React from 'react';

const TONES = {
  warning: 'bg-warning-surface text-warning-text',
  destructive: 'bg-(--destructive-surface) text-destructive',
};

type Props = {
  tone: keyof typeof TONES;
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
  action: React.ReactNode;
};

/** Sits on the composer, which covers its lower edge. */
export const ComposerNotice: React.FC<Props> = (props) => {
  const { tone, icon: Icon, title, children, action } = props;

  return (
    <div
      role='status'
      className='mx-3 -mb-3.5 animate-chat-entry rounded-t-xl bg-background'
    >
      <div
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-t-xl px-3 pt-2 pb-5.5 text-[13px]/5 ${TONES[tone]}`}
      >
        <Icon
          aria-hidden
          className='size-4 shrink-0 self-start max-sm:hidden'
        />
        <div className='min-w-0 flex-1 basis-60'>
          <p className='font-medium'>{title}</p>
          {children && <p className='text-description'>{children}</p>}
        </div>
        <div className='ml-auto flex items-center gap-2'>{action}</div>
      </div>
    </div>
  );
};
