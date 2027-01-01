import type React from 'react';

import { pageTitle } from '../lib';

import { PageHeader } from './page-header';
import { PagePanel } from './page-panel';

type Props = {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
};

export const Page: React.FC<Props> = (props) => {
  const { title, actions, children } = props;

  return (
    <>
      <title>{pageTitle(title)}</title>
      <PageHeader>
        <h1 className='truncate text-sm font-medium'>{title}</h1>
        {actions}
      </PageHeader>
      <PagePanel>{children}</PagePanel>
    </>
  );
};
