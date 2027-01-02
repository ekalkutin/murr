import React, { useState } from 'react';

import type {
  ChatsErrorCode,
  InstalledSkillDto,
} from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import type { AgentSkills } from '../model/use-agent-skills';

import { ConfirmDialog } from './confirm-dialog';
import { InstalledSkillFiles } from './installed-skill-files';
import { SkillPermissions } from './skill-permissions';
import { SkillSummary } from './skill-summary';
import { SplitViewPane } from './split-view-pane';
import { useSkillReason } from './use-skill-reason';

type Props = {
  machineId: string;
  skill: InstalledSkillDto;
  isJustAdded: boolean;
  isOnline: boolean;
  linkNotice?: React.ReactNode;
  onBack: () => void;
  onRemove: AgentSkills['remove'];
};

export const SkillDetails: React.FC<Props> = (props) => {
  const { machineId, skill, isJustAdded, isOnline } = props;
  const { linkNotice, onBack, onRemove } = props;
  const t = useMessages('agentSkills');
  const reasonOf = useSkillReason();
  const [areFilesShown, setAreFilesShown] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [refusal, setRefusal] = useState<ChatsErrorCode | null>(null);

  const remove = async () => {
    setIsPending(true);
    const code = await onRemove(skill.name);
    setIsPending(false);
    setRefusal(code);
    if (!code) setIsRemoving(false);
  };

  return (
    <SplitViewPane
      title={skill.name}
      backLabel={t('backToSkills')}
      onBack={onBack}
      linkNotice={linkNotice}
      footer={
        <React.Fragment>
          <Button
            variant='ghost'
            size='sm'
            className='text-muted-foreground hover:text-destructive'
            disabled={!isOnline}
            onClick={() => {
              setRefusal(null);
              setIsRemoving(true);
            }}
          >
            {t('remove')}
          </Button>
          <span
            role='status'
            className='truncate text-[13px] text-muted-foreground'
          >
            {isJustAdded && t('installed')}
          </span>
        </React.Fragment>
      }
    >
      <SkillSummary skill={skill} />
      <SkillPermissions skill={skill} />
      {areFilesShown ? (
        <InstalledSkillFiles machineId={machineId} source={skill.source} />
      ) : (
        <Button
          variant='secondary'
          size='sm'
          className='self-start'
          disabled={!isOnline}
          onClick={() => setAreFilesShown(true)}
        >
          {t('showFiles')}
        </Button>
      )}
      <ConfirmDialog
        isOpen={isRemoving}
        onClose={() => setIsRemoving(false)}
        title={t('removeTitle', { name: skill.name })}
        text={t('removeText')}
        error={refusal && t('notRemoved', { reason: reasonOf(refusal) })}
        cancelLabel={t('cancel')}
        confirmLabel={t('remove')}
        isPending={isPending || !isOnline}
        onConfirm={() => void remove()}
      />
    </SplitViewPane>
  );
};
