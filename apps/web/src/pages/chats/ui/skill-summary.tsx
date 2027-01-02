import { ExternalLinkIcon } from 'lucide-react';
import type React from 'react';

import type { FoundSkillDto } from '@murr/contracts/daemon/chats';

import { revealHidden } from '../lib/reveal-hidden';
import {
  shortCommit,
  skillSourceTitle,
  skillSourceUrl,
} from '../lib/skill-source';

type Props = {
  skill: FoundSkillDto;
};

export const SkillSummary: React.FC<Props> = (props) => {
  const { name, description, source } = props.skill;

  return (
    <div className='flex flex-col gap-1.5'>
      <h2 className='hidden text-base/6 font-semibold @2xl:block'>{name}</h2>
      <p className='max-w-prose text-[15px]/5.5 wrap-anywhere'>
        {revealHidden(description)}
      </p>
      <a
        href={skillSourceUrl(source)}
        target='_blank'
        rel='noreferrer'
        className='flex w-fit max-w-full items-center gap-1.5 text-[13px]/5 text-muted-foreground hover:text-foreground pointer-coarse:min-h-9'
      >
        <span className='truncate'>
          {skillSourceTitle(source)} · {shortCommit(source)}
        </span>
        <ExternalLinkIcon aria-hidden className='size-3.5 shrink-0' />
      </a>
    </div>
  );
};
