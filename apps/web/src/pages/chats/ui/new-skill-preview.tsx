import React from 'react';

import { Notice } from '@murr/ui/components/notice';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { isSameSource } from '../lib/skill-source';

import type { NewSkillProps } from './new-skill';
import { SkillFailure } from './skill-failure';
import { SkillFiles } from './skill-files';
import { SkillFilesSkeleton } from './skill-files-skeleton';
import { SkillPermissions } from './skill-permissions';
import { SkillSummary } from './skill-summary';
import { SplitViewPane } from './split-view-pane';
import { useSkillReason } from './use-skill-reason';

export const NewSkillPreview: React.FC<NewSkillProps> = (props) => {
  const { machineId, newSkill, installed, isOnline, linkNotice } = props;
  const { chosen, preview, failure, isInstalling } = newSkill;
  const t = useMessages('agentSkills');
  const reasonOf = useSkillReason();
  const skill = preview ?? chosen;
  if (!skill) return null;
  const namesake = installed.find(({ name }) => name === skill.name);

  const renderContent = () => {
    if (preview) return <SkillFiles machineId={machineId} preview={preview} />;
    return failure ? (
      <SkillFailure
        code={failure}
        onRetry={() => void newSkill.choose(skill)}
      />
    ) : (
      <SkillFilesSkeleton />
    );
  };

  const renderNotice = () => {
    if (!preview) return null;
    if (namesake)
      return (
        <Notice>
          {isSameSource(namesake.source, preview.source)
            ? t('alreadyAdded')
            : t('nameTaken', { name: preview.name })}
        </Notice>
      );
    return (
      <React.Fragment>
        {failure && (
          <Notice variant='destructive'>
            {t('notInstalled', { reason: reasonOf(failure) })}
          </Notice>
        )}
        <SkillPermissions skill={preview} />
      </React.Fragment>
    );
  };

  return (
    <SplitViewPane
      title={skill.name}
      backLabel={t('back')}
      onBack={newSkill.back}
      linkNotice={linkNotice}
      notice={renderNotice()}
      footer={
        <React.Fragment>
          <Button
            variant='ghost'
            size='sm'
            disabled={isInstalling}
            onClick={newSkill.back}
          >
            {t('back')}
          </Button>
          <Button
            size='sm'
            disabled={!isOnline || !preview || isInstalling || !!namesake}
            onClick={() => void newSkill.install()}
          >
            {t(isInstalling ? 'installing' : 'install')}
          </Button>
        </React.Fragment>
      }
    >
      <SkillSummary skill={skill} />
      {renderContent()}
    </SplitViewPane>
  );
};
