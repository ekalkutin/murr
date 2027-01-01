import type React from 'react';
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';

import {
  AgentStatus,
  selectAgentChats,
  useSendMessage,
  type Agent,
} from '../../../../entities/agent';
import { useMessages } from '../../../../shared/i18n';
import { DockIcon } from '../../../../shared/ui/dock-icons';
import { drawArea } from '../../lib/screen-markup';
import { cropPicture, pictureArea } from '../../lib/screen-picture';
import { fitRect, placePanel, type Rect } from '../../lib/screen-selection';
import { findScreenTargets } from '../../lib/screen-targets';
import { useMarkup } from '../../model/use-markup';
import { ChatComposer } from '../chat/chat-composer';
import { RoundButton } from '../round-button';

import { AgentSelect } from './agent-select';
import { AreaEditor } from './area-editor';
import { AreaPicker } from './area-picker';
import styles from './screen-ask.module.css';

const PANEL_WIDTH = 544;
const PANEL_HEIGHT = 54;
const EDITOR_MAX_WIDTH = 960;
const MARGIN = 24;

const iconButton = 'size-7 [&_svg]:size-3.5!';

const windowSize = () => ({ width: innerWidth, height: innerHeight });

type Props = {
  agents: Agent[];
  agent: Agent;
  picture: ImageBitmap;
  onReady: () => void;
  onSent: (agentId: string) => void;
  onClose: () => void;
};

export const ScreenAsk: React.FC<Props> = (props) => {
  const { agents, agent: firstAgent, picture } = props;
  const { onReady, onSent, onClose } = props;
  const t = useMessages('agentDock');
  const sendMessage = useSendMessage();
  const chats = useSelector(selectAgentChats);
  const markup = useMarkup();
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [view, setView] = useState(() => fitRect(picture, windowSize()));
  const [agent, setAgent] = useState(firstAgent);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState(false);
  const [question, setQuestion] = useState('');
  const [panelHeight, setPanelHeight] = useState(PANEL_HEIGHT);

  const targetAt = useMemo(
    () => findScreenTargets(picture, view),
    [picture, view],
  );
  const area = selection && pictureArea(picture, selection, view);
  const chat = chats[agent.id];
  const text = question.trim();
  const canSend = text !== '' && chat?.status !== AgentStatus.Working;

  useLayoutEffect(() => {
    if (!canvas.current) return;
    const { width, height } = picture;
    const whole = { x: 0, y: 0, width, height };
    drawArea(canvas.current, picture, whole, markup.marks);
  }, [picture, markup.marks]);

  useLayoutEffect(() => {
    if (panel.current && !editing) setPanelHeight(panel.current.offsetHeight);
  }, [question, editing, selection]);

  const reveal = useEffectEvent(onReady);
  useEffect(() => {
    const frame = requestAnimationFrame(() => reveal());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const resize = () => {
      setView(fitRect(picture, windowSize()));
      setSelection(null);
      setEditing(false);
    };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [picture]);

  const select = (next: Rect) => {
    setSelection(next);
    markup.clear();
  };
  const selectAnother = () => {
    setSelection(null);
    setEditing(false);
    markup.clear();
  };
  const ask = () => {
    if (!chat || !area) return;
    const image = cropPicture(picture, area, markup.marks);
    void sendMessage(agent.id, chat.openThreadId, text, image);
    onSent(agent.id);
  };

  const panelStyle = (): React.CSSProperties => {
    if (!selection || !area) return {};
    if (editing) {
      const wanted = Math.min(EDITOR_MAX_WIDTH, area.width + 32);
      const width = Math.min(
        view.width - MARGIN,
        Math.max(PANEL_WIDTH + 16, wanted),
      );
      return { top: '50%', left: (view.width - width) / 2, width };
    }
    const size = { width: PANEL_WIDTH, height: panelHeight };
    const { x, y, width } = placePanel(view, selection, size);
    return { top: y, left: x, width };
  };

  return createPortal(
    <div
      className='fixed inset-0 z-50 overflow-hidden bg-black font-reading tracking-[0.01rem] text-foreground select-none'
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        if (editing) setEditing(false);
        else onClose();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div
        style={{
          left: view.x,
          top: view.y,
          width: view.width,
          height: view.height,
        }}
        className='absolute'
      >
        <canvas ref={canvas} className='absolute inset-0 size-full' />
        {editing ? (
          <div className={styles.scrim} />
        ) : (
          <AreaPicker
            agent={agent}
            view={view}
            selection={selection}
            targetAt={targetAt}
            onSelect={select}
            onDraggingChange={setDragging}
            onClose={onClose}
          />
        )}
        {selection && area && (
          <section
            ref={panel}
            aria-label={t('askScreen')}
            className={styles.panel}
            style={panelStyle()}
            data-editing={editing ? '' : undefined}
            data-hidden={dragging ? '' : undefined}
          >
            {editing && (
              <AreaEditor
                picture={picture}
                area={area}
                markup={markup}
                onDone={() => setEditing(false)}
              />
            )}
            <div className='flex items-end gap-1 px-2 py-1.5'>
              <div className='flex min-h-10 max-w-[26%] min-w-0 flex-none items-center'>
                <AgentSelect
                  agents={agents}
                  agent={agent}
                  onChange={(id) =>
                    setAgent(agents.find((one) => one.id === id) ?? agent)
                  }
                />
              </div>
              <ChatComposer
                className={styles.composer}
                placeholder={t('askSelection')}
                draft={question}
                canSend={canSend}
                focused={!editing && !dragging}
                actions={
                  <>
                    {!editing && (
                      <RoundButton
                        label={t('markup')}
                        className={iconButton}
                        onClick={() => setEditing(true)}
                      >
                        <DockIcon name='pencil' />
                      </RoundButton>
                    )}
                    <RoundButton
                      label={t('selectAnother')}
                      className={iconButton}
                      onClick={selectAnother}
                    >
                      <DockIcon name='scan' />
                    </RoundButton>
                  </>
                }
                onDraftChange={setQuestion}
                onSend={ask}
              />
              <RoundButton
                label={t('close')}
                className={`${iconButton} mb-1.5`}
                onClick={onClose}
              >
                <DockIcon name='x' />
              </RoundButton>
            </div>
          </section>
        )}
      </div>
    </div>,
    document.body,
  );
};
