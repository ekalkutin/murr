import { UnplugIcon } from 'lucide-react';
import React from 'react';

import type { LinkFailure } from '@murr/link/client';

import { ComposerNotice } from './composer-notice';
import { useLinkFailureText } from './link-failure-text';
import { NoPathHelp } from './no-path-help';
import { RetryButton } from './retry-button';

type Props = {
  machineName: string;
  failure: LinkFailure;
  onRetry: () => void;
};

/** The chat stays on screen, but nothing can be sent. */
export const OfflineNotice: React.FC<Props> = (props) => {
  const { machineName, failure, onRetry } = props;
  const { title, text } = useLinkFailureText(failure, machineName);

  return (
    <ComposerNotice
      tone='destructive'
      icon={UnplugIcon}
      title={title}
      action={
        <React.Fragment>
          <NoPathHelp failure={failure} />
          <RetryButton
            variant='ghost'
            size='sm'
            failure={failure}
            onRetry={onRetry}
          />
        </React.Fragment>
      }
    >
      {text}
    </ComposerNotice>
  );
};
