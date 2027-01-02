import type React from 'react';
import { useState } from 'react';

import type { SkillSourceDto } from '@murr/contracts/daemon/chats';

import { useSkillPreview } from '../model/use-skill-content';

import { SkillFailure } from './skill-failure';
import { SkillFiles } from './skill-files';
import { SkillFilesSkeleton } from './skill-files-skeleton';

type Props = {
  machineId: string;
  source: SkillSourceDto;
};

/** Downloaded again: a commit has the same files. */
export const InstalledSkillFiles: React.FC<Props> = (props) => {
  const { machineId } = props;
  // The list brings equal sources again and again.
  const [source] = useState(props.source);
  const {
    content: preview,
    failure,
    retry,
  } = useSkillPreview(machineId, source);

  if (failure) return <SkillFailure code={failure} onRetry={retry} />;
  if (!preview) return <SkillFilesSkeleton />;
  return <SkillFiles machineId={machineId} preview={preview} />;
};
