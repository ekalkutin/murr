import type React from 'react';

import { pageTitle } from '../../../shared/lib';

type Props = {
  title: string;
  children: React.ReactNode;
};

export const SettingsSection: React.FC<Props> = (props) => {
  const { title, children } = props;

  return (
    <section>
      <title>{pageTitle(title)}</title>
      <h1 className='px-1 text-[15px]/5.5 font-semibold'>{title}</h1>
      <div className='mt-2 divide-y rounded-xl border px-4'>{children}</div>
    </section>
  );
};
