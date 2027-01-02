import { UnplugIcon } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { OfflineReason } from '../model/chats-source';

import { ScreenState } from './screen-state';

export const OFFLINE_TEXTS = {
  [OfflineReason.NetworkBlocked]: 'offlineBlocked',
  [OfflineReason.TimedOut]: 'offlineTimedOut',
} as const;

type Props = {
  machineName: string;
  reason: OfflineReason;
  onRetry: () => void;
};

export const OfflineState: React.FC<Props> = (props) => {
  const { machineName, reason, onRetry } = props;
  const t = useMessages('chats');

  return (
    <ScreenState
      media={<UnplugIcon className='size-10 text-muted-foreground' />}
      title={t('offlineTitle', { machine: machineName })}
      action={<Button onClick={onRetry}>{t('retry')}</Button>}
    >
      {t(OFFLINE_TEXTS[reason])} {t('offlineAdvice')}
    </ScreenState>
  );
};
