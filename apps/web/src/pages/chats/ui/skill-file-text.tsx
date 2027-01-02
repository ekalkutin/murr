import type React from 'react';

import { SkillLimits, type SkillSourceDto } from '@murr/contracts/daemon/chats';
import { Skeleton } from '@murr/ui/primitives/skeleton';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatSize } from '../lib/format-size';
import { useSkillFile } from '../model/use-skill-content';

import { ForeignText } from './foreign-text';
import { SkillFailure } from './skill-failure';

type Props = {
  machineId: string;
  source: SkillSourceDto;
  file: string;
};

export const SkillFileText: React.FC<Props> = (props) => {
  const { machineId, source, file } = props;
  const { content, failure, retry } = useSkillFile(machineId, source, file);
  const t = useMessages('agentSkills');
  const { locale } = useLanguage();

  if (failure)
    return (
      <div className='p-3'>
        <SkillFailure code={failure} onRetry={retry} />
      </div>
    );
  if (!content)
    return (
      <div role='status' aria-label={t('fileLoading')} className='p-3'>
        <Skeleton className='bg-control-active h-4 w-2/5' />
      </div>
    );
  if (content.text === null)
    return (
      <p className='p-3 text-[13px]/5 text-muted-foreground'>
        {t('notShown', {
          size: formatSize(SkillLimits.shownFileMaxBytes, locale),
        })}
      </p>
    );
  return <ForeignText label={file} text={content.text} />;
};
