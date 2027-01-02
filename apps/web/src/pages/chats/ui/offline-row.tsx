import { UnplugIcon } from 'lucide-react';
import type React from 'react';

import type { LinkFailure } from '@murr/link/client';

import { useLinkFailureText } from './link-failure-text';
import { NoPathHelp } from './no-path-help';
import { RetryButton } from './retry-button';

type Props = {
  machineName: string;
  failure: LinkFailure;
  onRetry: () => void;
};

/** Says why the list lacks the chats of a machine. */
export const OfflineRow: React.FC<Props> = (props) => {
  const { machineName, failure, onRetry } = props;
  const { title, text } = useLinkFailureText(failure, machineName);

  return (
    <div className='mb-2 flex items-center gap-3 px-2 text-sm text-muted-foreground'>
      <UnplugIcon aria-hidden className='size-4 shrink-0' />
      <p className='min-w-0 flex-1'>
        {title}
        <span className='block text-[13px]/4.5'>
          {text} <NoPathHelp failure={failure} />
        </span>
      </p>
      <RetryButton
        variant='ghost'
        size='sm'
        failure={failure}
        onRetry={onRetry}
      />
    </div>
  );
};
