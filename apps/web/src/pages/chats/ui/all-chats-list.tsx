import type React from 'react';
import { useId, useState } from 'react';
import { generatePath, Link } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { ChatSection, chatSections, type ListedChat } from '../model/all-chats';

import { AllChatsRow } from './all-chats-row';
import { AllChatsSectionTitle } from './all-chats-section-title';
import { STATUS_VIEWS } from './listed-status-view';

/** How many chats of a long section are on screen at first. */
const SHOWN_AT_FIRST: Partial<Record<ChatSection, number>> = {
  [ChatSection.Rest]: 5,
  [ChatSection.Archived]: 2,
};

export const listedChatElementId = (chatId: string): string =>
  `listed-chat-${chatId}`;

type Props = {
  chats: ListedChat[];
  selectedId: string | null;
  /** Just started here, so it lights up once. */
  startedId: string | null;
};

export const AllChatsList: React.FC<Props> = (props) => {
  const { chats, selectedId, startedId } = props;
  const t = useMessages('chats');
  const headingId = useId();
  const [expanded, setExpanded] = useState<ChatSection[]>([]);

  return chatSections(chats).map(({ section, chats: all }) => {
    const limit = SHOWN_AT_FIRST[section] ?? Infinity;
    const isLong = all.length > limit;
    const isExpanded = expanded.includes(section);
    const shown = isExpanded
      ? all
      : all.filter(({ id }, index) => index < limit || id === selectedId);
    const isQuiet = section === ChatSection.Archived;

    return (
      <section
        key={section}
        aria-labelledby={`${headingId}-${section}`}
        className='mb-4 flex flex-col gap-0.5'
      >
        <h2 id={`${headingId}-${section}`}>
          <AllChatsSectionTitle section={section} count={all.length} />
        </h2>
        <ul className='flex flex-col gap-0.5'>
          {shown.map(({ id, agent, title, status }) => {
            const isSelected = id === selectedId;

            return (
              <li key={id}>
                <Link
                  id={listedChatElementId(id)}
                  // A click on the open one closes it.
                  to={
                    isSelected
                      ? Routes.AllChats
                      : generatePath(Routes.ChatInAllChats, {
                          agentId: agent.id,
                          chatId: id,
                        })
                  }
                  replace={selectedId !== null}
                  title={title}
                  aria-label={t('listedChat', {
                    title,
                    agent: agent.name,
                    status: t(STATUS_VIEWS[status].label),
                  })}
                  aria-current={isSelected || undefined}
                  className={`block rounded-md transition-colors duration-fast focus-visible:-outline-offset-1 ${isSelected ? 'chat-selected-row' : `hover:bg-control ${isQuiet ? 'opacity-55' : ''}`} ${id === startedId ? 'animate-chat-started' : ''}`}
                >
                  <AllChatsRow title={title} agent={agent} status={status} />
                </Link>
              </li>
            );
          })}
        </ul>
        {isLong && (
          <Button
            variant='ghost'
            size='sm'
            className='self-start text-muted-foreground'
            aria-expanded={isExpanded}
            onClick={() =>
              setExpanded(
                isExpanded
                  ? expanded.filter((other) => other !== section)
                  : [...expanded, section],
              )
            }
          >
            {isExpanded ? t('showLess') : t('showAll', { count: all.length })}
          </Button>
        )}
      </section>
    );
  });
};
