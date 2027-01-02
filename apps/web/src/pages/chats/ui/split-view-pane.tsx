import type React from 'react';

import { SplitViewHeader } from './split-view-header';

type Props = {
  title: string;
  backLabel: string;
  onBack: () => void;
  linkNotice?: React.ReactNode;
  /** Always in sight above the buttons. */
  notice?: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
};

export const SplitViewPane: React.FC<Props> = (props) => {
  const { title, backLabel, onBack, linkNotice, notice } = props;
  const { footer, children } = props;

  return (
    <div className='flex h-full min-h-0 min-w-0 flex-col'>
      <SplitViewHeader title={title} backLabel={backLabel} onBack={onBack} />
      {linkNotice && <div className='px-3 pt-3'>{linkNotice}</div>}
      <div className='flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3'>
        {children}
      </div>
      {notice && (
        <div className='flex shrink-0 flex-col gap-2 border-t border-input p-3'>
          {notice}
        </div>
      )}
      <footer className='flex h-12 shrink-0 items-center justify-between gap-3 border-t border-input pr-3 pl-px pointer-coarse:h-14'>
        {footer}
      </footer>
    </div>
  );
};
