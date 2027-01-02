import type React from 'react';
import { useEffect } from 'react';
import { useBlocker } from 'react-router';

import { useMessages } from '../../../shared/i18n';

import { ConfirmDialog } from './confirm-dialog';

type Props = {
  hasUnsaved: boolean;
};

/** Unsaved text is kept nowhere, so it must not go away by accident. */
export const LeaveMemoryGuard: React.FC<Props> = (props) => {
  const { hasUnsaved } = props;
  const t = useMessages('agentMemory');
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsaved && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsaved]);

  return (
    <ConfirmDialog
      isOpen={blocker.state === 'blocked'}
      onClose={() => blocker.reset?.()}
      title={t('leaveTitle')}
      text={t('leaveText')}
      cancelLabel={t('stay')}
      confirmLabel={t('leave')}
      onConfirm={() => blocker.proceed?.()}
    />
  );
};
