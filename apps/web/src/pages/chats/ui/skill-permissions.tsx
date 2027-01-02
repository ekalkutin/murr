import { TriangleAlertIcon } from 'lucide-react';
import React from 'react';

import type { InstalledSkillDto } from '@murr/contracts/daemon/chats';

import { useMessages } from '../../../shared/i18n';
import { revealHidden } from '../lib/reveal-hidden';

type Props = {
  skill: Pick<InstalledSkillDto, 'allowedTools' | 'hasHooks'>;
};

/** What the skill does without a question. */
export const SkillPermissions: React.FC<Props> = (props) => {
  const { allowedTools, hasHooks } = props.skill;
  const t = useMessages('agentSkills');
  if (!allowedTools.length && !hasHooks) return null;

  return (
    <div
      role='note'
      className='flex gap-2 rounded-control bg-warning-surface px-3 py-2 text-[13px]/4.5 text-warning-text'
    >
      <TriangleAlertIcon aria-hidden className='mt-px size-4 shrink-0' />
      <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
        {allowedTools.length > 0 && (
          <React.Fragment>
            <p>{t('allowedTools')}</p>
            <ul
              tabIndex={0}
              aria-label={t('allowedTools')}
              className='flex max-h-28 flex-col gap-0.5 overflow-y-auto font-mono text-foreground'
            >
              {allowedTools.map((tool, index) => (
                <li key={index} className='wrap-anywhere'>
                  {revealHidden(tool)}
                </li>
              ))}
            </ul>
          </React.Fragment>
        )}
        {hasHooks && <p>{t('hooks')}</p>}
      </div>
    </div>
  );
};
