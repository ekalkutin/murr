import type React from 'react';

import { useMessages } from '../../../shared/i18n';
import { ChatSection } from '../model/all-chats';

const TITLES = {
  [ChatSection.NeedsYou]: 'sectionNeedsYou',
  [ChatSection.Working]: 'sectionWorking',
  [ChatSection.Waiting]: 'sectionWaiting',
  [ChatSection.Rest]: 'sectionRest',
  [ChatSection.Archived]: 'sectionArchived',
} as const;

type Props = {
  section: ChatSection;
  count: number;
};

export const AllChatsSectionTitle: React.FC<Props> = (props) => {
  const { section, count } = props;
  const t = useMessages('chats');

  return (
    <span className='flex h-7 items-center gap-1.5 px-2 text-[13px] font-medium text-muted-foreground'>
      {t(TITLES[section])}
      <span className='font-reading tabular-nums'>{count}</span>
    </span>
  );
};
