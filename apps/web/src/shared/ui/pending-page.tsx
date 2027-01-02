import type React from 'react';

import { Notice } from '@murr/ui/components/notice';
import { Spinner } from '@murr/ui/primitives/spinner';

import { errorKey, useErrorText } from '../errors';

import { Page } from './page';

type Props = {
  title: string;
  error?: unknown;
};

/** Stands in for a page until its data is loaded. */
export const PendingPage: React.FC<Props> = (props) => {
  const { title, error } = props;
  const errorText = useErrorText();

  return (
    <Page title={title}>
      {error ? (
        <div className='px-4 py-6 md:px-6'>
          <Notice variant='destructive' className='mx-auto max-w-180'>
            {errorText({ message: errorKey(error) })}
          </Notice>
        </div>
      ) : (
        <Spinner className='m-auto' />
      )}
    </Page>
  );
};
