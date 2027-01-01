import type React from 'react';
import { useLayoutEffect, useRef } from 'react';

import { AgentAvatar, AgentMood, type Agent } from '../../../entities/agent';
import { useMessages } from '../../../shared/i18n';
import { DockIcon } from '../../../shared/ui/dock-icons';
import { DOCK_LEFT, STAGE_WIDTH } from '../lib/dock-geometry';
import type { DockScene } from '../lib/dock-scene';
import { useLook, useShelf } from '../model/use-shelf';

import styles from './agent-dock.module.css';
import shelfStyles from './dock-shelf.module.css';

const DOCK_GAP = 12;
const FOLDED_KEY = 'folded';

export type FinishedItem = {
  messageId: string;
  agent: Agent;
  threadId: string;
  text: string;
};

type Props = {
  scene: DockScene;
  items: FinishedItem[];
  hidden: boolean;
  onOpen: (item: FinishedItem) => void;
  onExpired: (messageId: string) => void;
};

/** Cards with finished replies next to the seats of their agents. */
export const DockShelf: React.FC<Props> = (props) => {
  const { scene, items, hidden, onOpen, onExpired } = props;
  const t = useMessages('agentDock');
  const shelf = useShelf(items, onExpired);
  const { shown, folded } = shelf;
  const elements = useRef(new Map<string, HTMLElement>());
  const visible = !hidden && items.length > 0;

  useLook(
    (target) =>
      target.closest('[data-dock-look]') !== null &&
      scene.refs.stage.current?.contains(target) === true,
    shelf.setLooking,
  );

  const cards = [
    ...(folded > 0 ? [{ key: FOLDED_KEY, agentId: null }] : []),
    ...shown.map(({ messageId, agent }) => ({
      key: messageId,
      agentId: agent.id,
    })),
  ];
  const cardKeys = cards.map(({ key }) => key).join(' ');
  useLayoutEffect(() => {
    scene.updateShelf(
      cards.flatMap(({ key, agentId }) => {
        const element = elements.current.get(key);
        return element ? [{ key, agentId, element }] : [];
      }),
      visible,
    );
    // The keys stand for the cards, which are new objects on every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, cardKeys, visible]);

  const keepElement = (key: string) => (element: HTMLElement | null) => {
    if (element) elements.current.set(key, element);
    return () => {
      elements.current.delete(key);
    };
  };

  return (
    <ul
      aria-label={t('finished')}
      hidden={!visible}
      data-dock-look
      className={shelfStyles.shelf}
      style={{ right: STAGE_WIDTH - DOCK_LEFT + DOCK_GAP }}
    >
      {folded > 0 && (
        <li ref={keepElement(FOLDED_KEY)} className={shelfStyles.item}>
          <button
            type='button'
            className={`${shelfStyles.more} ${styles.round}`}
            onClick={shelf.expand}
          >
            {t('moreFinished', { count: folded })}
          </button>
        </li>
      )}
      {shown.map((item) => (
        <li
          key={item.messageId}
          ref={keepElement(item.messageId)}
          className={shelfStyles.item}
          data-leaving={shelf.isLeaving(item.messageId) ? '' : undefined}
        >
          <button
            type='button'
            className={`${shelfStyles.result} ${styles.round}`}
            aria-label={t('finishedBy', {
              name: item.agent.name,
              text: item.text,
            })}
            onClick={() => onOpen(item)}
          >
            <AgentAvatar
              agent={item.agent}
              mood={AgentMood.Responded}
              size={32}
            />
            <DockIcon
              name='message-square-text'
              className='ml-2 size-4 shrink-0 text-muted-foreground'
            />
            <span className='ml-2 max-w-60 truncate font-medium'>
              {item.text}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};
