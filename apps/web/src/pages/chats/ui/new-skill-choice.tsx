import React, { useState } from 'react';

import { Button } from '@murr/ui/primitives/button';
import { Input } from '@murr/ui/primitives/input';

import { useMessages } from '../../../shared/i18n';
import { revealHidden } from '../lib/reveal-hidden';

import type { NewSkillProps } from './new-skill';
import { SplitViewPane } from './split-view-pane';

/** Fewer are seen at once. */
const FILTERED_FROM = 8;

export const NewSkillChoice: React.FC<NewSkillProps> = (props) => {
  const { newSkill, installed, isOnline, linkNotice } = props;
  const { found } = newSkill;
  const t = useMessages('agentSkills');
  const [filter, setFilter] = useState('');
  const shown = found.filter(({ name }) =>
    name.includes(filter.trim().toLowerCase()),
  );
  const installedNames = new Set(installed.map(({ name }) => name));

  return (
    <SplitViewPane
      title={t('newSkill')}
      backLabel={t('back')}
      onBack={newSkill.back}
      linkNotice={linkNotice}
      footer={
        <Button variant='ghost' size='sm' onClick={newSkill.back}>
          {t('back')}
        </Button>
      }
    >
      <h2 className='text-[13px] font-medium text-muted-foreground'>
        {t('found', { count: found.length })}
      </h2>
      {found.length >= FILTERED_FROM && (
        <Input
          type='search'
          className='h-9 shrink-0 pointer-coarse:h-11'
          aria-label={t('filter')}
          placeholder={t('filter')}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      )}
      {shown.length === 0 && (
        <p role='status' className='text-[15px]/5.5 text-muted-foreground'>
          {t('nothingMatches')}
        </p>
      )}
      <ul className='-mx-2 -mt-2 flex flex-col gap-0.5'>
        {shown.map((skill) => (
          <li key={skill.source.path}>
            <button
              type='button'
              disabled={!isOnline}
              onClick={() => void newSkill.choose(skill)}
              className='flex w-full flex-col gap-0.5 rounded-lg p-2 text-left transition-colors duration-fast hover:bg-control focus-visible:-outline-offset-1 disabled:opacity-50'
            >
              <span className='flex w-full items-baseline gap-2'>
                <span className='min-w-0 flex-1 truncate text-[15px]/5 font-medium'>
                  {skill.name}
                </span>
                {installedNames.has(skill.name) && (
                  <span className='shrink-0 text-[13px] text-muted-foreground'>
                    {t('isAdded')}
                  </span>
                )}
              </span>
              <span className='line-clamp-2 text-[13px]/4.5 wrap-anywhere text-muted-foreground'>
                {revealHidden(skill.description)}
              </span>
              {skill.source.path && (
                <span className='w-full truncate font-mono text-xs/4.5 text-muted-foreground'>
                  {skill.source.path}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </SplitViewPane>
  );
};
