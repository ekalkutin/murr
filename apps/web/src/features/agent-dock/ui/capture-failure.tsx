import type React from 'react';

import { useMessages } from '../../../shared/i18n';
import { DockIcon } from '../../../shared/ui/dock-icons';

import { RoundButton } from './round-button';

type Props = { onDismiss: () => void };

export const CaptureFailure: React.FC<Props> = (props) => {
  const { onDismiss } = props;
  const t = useMessages('agentDock');

  return (
    <div
      role='alert'
      className='fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-popover py-1 pr-1 pl-4 text-[14px] shadow-lg'
    >
      {t('captureFailed')}
      <RoundButton label={t('close')} onClick={onDismiss}>
        <DockIcon name='x' />
      </RoundButton>
    </div>
  );
};
