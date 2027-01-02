import { UnplugIcon } from 'lucide-react';
import type React from 'react';

import type { LinkFailure } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

import { useLinkFailureText } from './link-failure-text';
import { OpenPortHelp } from './open-port-help';

type Props = {
  machineName: string;
  failure: LinkFailure;
  onRetry: () => void;
};

/** Says why the list lacks the chats of a machine. */
export const OfflineRow: React.FC<Props> = (props) => {
  const { machineName, failure, onRetry } = props;
  const t = useMessages('chats');
  const { title, text } = useLinkFailureText(failure, machineName);

  return (
    <div className='mb-2 flex items-center gap-3 px-2 text-sm text-muted-foreground'>
      <UnplugIcon aria-hidden className='size-4 shrink-0' />
      <p className='min-w-0 flex-1'>
        {title}
        <span className='block text-[13px]/4.5'>
          {text} <OpenPortHelp failure={failure} />
        </span>
      </p>
      <Button variant='ghost' size='sm' onClick={onRetry}>
        {t('retry')}
      </Button>
    </div>
  );
};
