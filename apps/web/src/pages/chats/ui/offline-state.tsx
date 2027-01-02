import { UnplugIcon } from 'lucide-react';
import type React from 'react';

import type { LinkFailure } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

import { useLinkFailureText } from './link-failure-text';
import { ScreenState } from './screen-state';

type Props = {
  machineName: string;
  failure: LinkFailure;
  onRetry: () => void;
};

export const OfflineState: React.FC<Props> = (props) => {
  const { machineName, failure, onRetry } = props;
  const t = useMessages('chats');
  const { title, text } = useLinkFailureText(failure, machineName);

  return (
    <ScreenState
      media={<UnplugIcon className='size-10 text-muted-foreground' />}
      title={title}
      action={<Button onClick={onRetry}>{t('retry')}</Button>}
    >
      {text}
    </ScreenState>
  );
};
