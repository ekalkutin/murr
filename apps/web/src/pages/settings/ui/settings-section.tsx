import type React from 'react';

import { ItemGroup } from '@murr/ui/primitives/item';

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
      <h2 className='text-2xl/7.5 font-semibold select-none'>{title}</h2>
      <ItemGroup className='mt-6'>{children}</ItemGroup>
    </section>
  );
};
