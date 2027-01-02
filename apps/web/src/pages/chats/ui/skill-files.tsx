import { ChevronRightIcon } from 'lucide-react';
import type React from 'react';

import type { SkillPreviewDto } from '@murr/contracts/daemon/chats';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@murr/ui/primitives/collapsible';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatSize } from '../lib/format-size';
import { SKILL_INSTRUCTIONS_FILE, sortSkillFiles } from '../lib/skill-files';

import { ForeignText } from './foreign-text';
import { SkillFileText } from './skill-file-text';

type Props = {
  machineId: string;
  preview: SkillPreviewDto;
};

export const SkillFiles: React.FC<Props> = (props) => {
  const { machineId, preview } = props;
  const { source, instructions, files } = preview;
  const t = useMessages('agentSkills');
  const { locale } = useLanguage();

  return (
    <section className='flex flex-col gap-1'>
      <h3 className='flex h-7 items-center text-[13px] font-medium text-muted-foreground'>
        {t('files', { count: files.length })}
      </h3>
      <ul className='divide-y divide-input overflow-hidden rounded-control border border-input'>
        {sortSkillFiles(files).map(({ path, sizeBytes, isScript }) => (
          <li key={path}>
            <Collapsible defaultOpen={path === SKILL_INSTRUCTIONS_FILE}>
              <CollapsibleTrigger className='group/file flex h-9 w-full items-center gap-2 px-2 text-left text-[13px] transition-colors duration-fast hover:bg-control focus-visible:-outline-offset-1 pointer-coarse:h-11'>
                <ChevronRightIcon
                  aria-hidden
                  className='size-4 shrink-0 text-muted-foreground group-data-panel-open/file:rotate-90'
                />
                <span className='min-w-0 flex-1 truncate' title={path}>
                  {path}
                </span>
                {isScript && (
                  <span className='shrink-0 text-warning-text'>
                    {t('script')}
                  </span>
                )}
                <span className='shrink-0 text-muted-foreground tabular-nums'>
                  {formatSize(sizeBytes, locale)}
                </span>
              </CollapsibleTrigger>
              <CollapsibleContent className='border-t border-input'>
                {path === SKILL_INSTRUCTIONS_FILE ? (
                  <ForeignText label={path} text={instructions} />
                ) : (
                  <SkillFileText
                    machineId={machineId}
                    source={source}
                    file={path}
                  />
                )}
              </CollapsibleContent>
            </Collapsible>
          </li>
        ))}
      </ul>
    </section>
  );
};
