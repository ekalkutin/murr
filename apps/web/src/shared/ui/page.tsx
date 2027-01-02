import React from 'react';

import { pageTitle } from '../lib';

import { PageHeader } from './page-header';
import { PagePanel } from './page-panel';

type Props = {
  title: string;
  children: React.ReactNode;
};

export const Page: React.FC<Props> = (props) => {
  const { title, children } = props;

  return (
    <React.Fragment>
      <title>{pageTitle(title)}</title>
      <PageHeader>
        <h1 className='truncate text-sm font-medium select-none'>{title}</h1>
      </PageHeader>
      <PagePanel>{children}</PagePanel>
    </React.Fragment>
  );
};
