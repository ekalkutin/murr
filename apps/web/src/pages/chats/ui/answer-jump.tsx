import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';
import {
  useMessageScroller,
  useMessageScrollerVisibility,
} from '@murr/ui/primitives/message-scroller';

import { useMessages } from '../../../shared/i18n';
import type { FeedEntry } from '../model/chat-feed';

type Props = {
  feed: FeedEntry[];
  position: number;
};

/** Leads to the request that waits for the user while it is out of sight. */
export const AnswerJump: React.FC<Props> = (props) => {
  const { feed, position } = props;
  const t = useMessages('chats');
  const { scrollToMessage } = useMessageScroller();
  const { visibleMessageIds } = useMessageScrollerVisibility();
  const target = feed.find(
    (entry) => entry.kind === 'item' && entry.item.position === position,
  );

  if (!target || visibleMessageIds.includes(target.id)) return null;
  const firstVisible = feed.findIndex(({ id }) =>
    visibleMessageIds.includes(id),
  );
  const isBelow = firstVisible !== -1 && firstVisible < feed.indexOf(target);
  return (
    <Button
      size='sm'
      className='absolute top-3 left-1/2 z-1 -translate-x-1/2 animate-chat-entry rounded-full px-3 shadow-md'
      onClick={() => scrollToMessage(target.id, { align: 'center' })}
    >
      {isBelow ? <ArrowDownIcon /> : <ArrowUpIcon />}
      {t('toAnswer')}
    </Button>
  );
};
