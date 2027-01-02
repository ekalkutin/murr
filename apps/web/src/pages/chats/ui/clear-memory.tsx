import React, { useState } from 'react';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import type { AgentMemory } from '../model/use-agent-memory';

import { ConfirmDialog } from './confirm-dialog';
import { useMemoryReason } from './use-memory-reason';

type Props = {
  agentName: string;
  isDisabled: boolean;
  onClear: AgentMemory['clear'];
};

export const ClearMemory: React.FC<Props> = (props) => {
  const { agentName, isDisabled, onClear } = props;
  const t = useMessages('agentMemory');
  const reasonOf = useMemoryReason();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [refusal, setRefusal] = useState<ChatsErrorCode | null>(null);

  const clear = async () => {
    setIsPending(true);
    const code = await onClear();
    setIsPending(false);
    setRefusal(code);
    if (!code) setIsOpen(false);
  };

  return (
    <React.Fragment>
      <Button
        variant='ghost'
        size='sm'
        className='text-muted-foreground hover:text-destructive'
        disabled={isDisabled}
        onClick={() => {
          setRefusal(null);
          setIsOpen(true);
        }}
      >
        {t('clear')}
      </Button>
      <ConfirmDialog
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t('clearTitle')}
        text={t('clearText', { name: agentName })}
        error={
          refusal &&
          t('notCleared', {
            reason:
              refusal === ChatsErrorCode.MemoryChanged
                ? t('reasonBusy')
                : reasonOf(refusal),
          })
        }
        cancelLabel={t('cancel')}
        confirmLabel={t('clear')}
        isPending={isPending || isDisabled}
        onConfirm={() => void clear()}
      />
    </React.Fragment>
  );
};
