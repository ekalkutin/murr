import { UnplugIcon } from 'lucide-react';
import React from 'react';

import type { LinkFailure } from '@murr/link/client';

import { useLinkFailureText } from './link-failure-text';
import { NoPathHelp } from './no-path-help';
import { RetryButton } from './retry-button';
import { ScreenState } from './screen-state';

type Props = {
  machineName: string;
  failure: LinkFailure;
  onRetry: () => void;
};

export const OfflineState: React.FC<Props> = (props) => {
  const { machineName, failure, onRetry } = props;
  const { title, text } = useLinkFailureText(failure, machineName);

  return (
    <ScreenState
      media={<UnplugIcon className='size-10 text-muted-foreground' />}
      title={title}
      action={
        <React.Fragment>
          <RetryButton failure={failure} onRetry={onRetry} />
          <NoPathHelp failure={failure} />
        </React.Fragment>
      }
    >
      {text}
    </ScreenState>
  );
};
