import { UnplugIcon } from 'lucide-react';
import React from 'react';

import type { LinkFailure } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

import { ComposerNotice } from './composer-notice';
import { useLinkFailureText } from './link-failure-text';
import { OpenPortHelp } from './open-port-help';

type Props = {
  machineName: string;
  failure: LinkFailure;
  onRetry: () => void;
};

/** The chat stays on screen, but nothing can be sent. */
export const OfflineNotice: React.FC<Props> = (props) => {
  const { machineName, failure, onRetry } = props;
  const t = useMessages('chats');
  const { title, text } = useLinkFailureText(failure, machineName);

  return (
    <ComposerNotice
      tone='destructive'
      icon={UnplugIcon}
      title={title}
      action={
        <React.Fragment>
          <OpenPortHelp failure={failure} />
          <Button variant='ghost' size='sm' onClick={onRetry}>
            {t('retry')}
          </Button>
        </React.Fragment>
      }
    >
      {text}
    </ComposerNotice>
  );
};
