import type React from 'react';

import { Bubble, BubbleContent } from '@murr/ui/primitives/bubble';

import { MessageAuthor, type AgentMessage } from '../../../../entities/agent';
import { useMessages } from '../../../../shared/i18n';
import { useChatScroll } from '../../model/use-chat-scroll';
import dockStyles from '../agent-dock.module.css';

import styles from './chat.module.css';
import { MessageText } from './message-text';

const bubbleClass = 'max-w-[85%] flex-none';
const contentClass =
  'rounded-[20px] px-3 py-2 text-[14px] leading-[1.625] wrap-anywhere';

type Props = {
  agentName: string;
  messages: AgentMessage[];
  writing: boolean;
};

export const ChatLog: React.FC<Props> = (props) => {
  const { agentName, messages, writing } = props;
  const t = useMessages('agentDock');
  const { log, content, thumb } = useChatScroll();

  return (
    <div className='relative flex min-h-0 flex-1 flex-col'>
      <div
        ref={log}
        role='log'
        aria-live='polite'
        className={`${styles.messages} ${dockStyles.fades}`}
      >
        <div ref={content} className='flex min-h-full flex-col gap-2'>
          {messages.length === 0 && !writing && (
            <p className='my-auto text-center text-[14px] text-(--dock-muted)'>
              {t('empty', { name: agentName })}
            </p>
          )}
          {messages.map(({ id, author, text, image }) => {
            const own = author === MessageAuthor.User;
            return (
              <Bubble
                key={id}
                align={own ? 'end' : 'start'}
                variant={own ? 'secondary' : 'muted'}
                className={bubbleClass}
              >
                <BubbleContent
                  className={`${contentClass} ${own ? 'bg-(--dock-raised)!' : 'bg-control!'}`}
                >
                  {image && (
                    <img
                      src={image}
                      alt={t('selectedArea')}
                      className='mb-2 block max-h-24 max-w-[min(176px,100%)] rounded-lg'
                    />
                  )}
                  <MessageText text={text} />
                </BubbleContent>
              </Bubble>
            );
          })}
          {writing && (
            <Bubble variant='muted' className={bubbleClass}>
              <BubbleContent className={`${contentClass} bg-control!`}>
                <span role='status' className='flex py-1'>
                  <span aria-hidden className={styles.typing}>
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className='sr-only'>
                    {t('writing', { name: agentName })}
                  </span>
                </span>
              </BubbleContent>
            </Bubble>
          )}
        </div>
      </div>
      <div ref={thumb} aria-hidden className={styles.thumb} />
    </div>
  );
};
