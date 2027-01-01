import type React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import type { DockWindowApi } from '@murr/platform';
import { FrostedContextMenuContent } from '@murr/ui/components/frosted-menu';
import {
  ContextMenu,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@murr/ui/primitives/context-menu';

import {
  agentsSlice,
  AgentStatus,
  AmbientMotionContext,
  selectAgentChats,
  selectAgents,
} from '../../../entities/agent';
import { Routes, type Route } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { DockIcon } from '../../../shared/ui/dock-icons';
import {
  DOCK_LEFT,
  DOCK_PAD,
  DOCK_WIDTH,
  PANEL_GAP,
  PANEL_HEIGHT,
  PANEL_WIDTH,
  STAGE_WIDTH,
} from '../lib/dock-geometry';
import { DockScene } from '../lib/dock-scene';
import { agentDockSlice, selectDock } from '../model/agent-dock-slice';
import { useDockPreferences } from '../model/use-dock-preferences';
import { useDockPresence, useIdle } from '../model/use-dock-presence';
import { useDocumentFocused } from '../model/use-document-focused';
import { useEdgeDrag } from '../model/use-edge-drag';
import { useOutsidePress } from '../model/use-outside-press';
import { useOverlayWindow } from '../model/use-overlay-window';
import { useScreenAsk } from '../model/use-screen-ask';
import { useSeatDrag } from '../model/use-seat-drag';
import { useStageFit } from '../model/use-stage-fit';

import { AddAgentMenu } from './add-agent-menu';
import styles from './agent-dock.module.css';
import type { AgentActions } from './agent-menu-items';
import { CaptureFailure } from './capture-failure';
import { DockChat } from './chat/dock-chat';
import { DockLiquid } from './dock-liquid';
import { DockSeat } from './dock-seat';
import { DockShelf } from './dock-shelf';
import { EdgeStrip } from './edge-strip';
import { ScreenAsk } from './screen-ask/screen-ask';

const { chatOpened, chatClosed, seatAdded, seatRemoved, replyDismissed } =
  agentDockSlice.actions;

const isPresent = <T,>(value: T | undefined): value is T => value !== undefined;

type Props = {
  /** Given when the dock fills its own window above other apps. */
  overlay?: DockWindowApi;
  onNavigate: (route: Route) => void;
};

export const AgentDock: React.FC<Props> = (props) => {
  const { overlay, onNavigate } = props;
  const t = useMessages('agentDock');
  const dispatch = useDispatch();
  const agents = useSelector(selectAgents);
  const chats = useSelector(selectAgentChats);
  const { openAgentId, unread, finished } = useSelector(selectDock);
  const { preferences, updatePreferences } = useDockPreferences();
  const { enabled, edge, autoHide, offset, seats } = preferences;

  const findAgent = (id: string | null) =>
    agents.find((agent) => agent.id === id);
  const seated = seats.map(findAgent).filter(isPresent);
  const seatIds = seated.map(({ id }) => id).join(' ');

  const [scene] = useState(
    () => new DockScene(seatIds ? seatIds.split(' ') : [], !enabled),
  );
  const [pinned, setPinned] = useState(false);
  const [nearStrip, setNearStrip] = useState(false);
  const [shownAgentId, setShownAgentId] = useState(openAgentId);
  // The chat stays in the panel while it closes.
  if (openAgentId && openAgentId !== shownAgentId) setShownAgentId(openAgentId);
  const shownAgent = findAgent(shownAgentId);
  const shownChat = shownAgent && chats[shownAgent.id];

  const area = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const seatElements = useRef(new Map<string, HTMLElement>());
  const fit = useStageFit(area);
  const screenAsk = useScreenAsk(overlay);

  const closeChat = () => {
    setPinned(false);
    dispatch(chatClosed());
  };
  const closeUnpinnedChat = () => {
    if (openAgentId && !pinned) closeChat();
  };
  const closeChatToSeat = () => {
    closeChat();
    if (!openAgentId) return;
    const seat = seatElements.current.get(openAgentId);
    seat?.querySelector('button')?.focus({ preventScroll: true });
  };
  const openSettings = () => onNavigate(Routes.DockSettings);
  const hideDock = () => {
    closeChat();
    updatePreferences({ enabled: false });
  };
  const actionsFor = (agentId: string): AgentActions => {
    const { start } = screenAsk;
    return {
      openInMain: () => {
        closeChat();
        onNavigate(Routes.Agents);
      },
      askScreen:
        start &&
        (() => {
          closeUnpinnedChat();
          void start(agentId);
        }),
      remove: () => {
        if (agentId === openAgentId) closeChat();
        scene.dropOut(agentId, () => dispatch(seatRemoved(agentId)));
      },
    };
  };

  const edgeDrag = useEdgeDrag({
    scene,
    offset,
    room: overlay ? screen.availHeight - window.innerHeight : fit.room,
    onMove: (next) => {
      if (overlay) overlay.moveTo(next);
      else if (frame.current) frame.current.style.top = `${fit.top(next)}px`;
    },
    onMoved: (next) => updatePreferences({ offset: next }),
  });
  const top = fit.top(overlay ? 0.5 : offset);
  const seatDrag = useSeatDrag({
    scene,
    onStart: closeChat,
    onReordered: (next) => updatePreferences({ seats: next }),
  });
  const markPressInside = useOutsidePress(closeUnpinnedChat);
  useOverlayWindow(overlay, closeUnpinnedChat);

  const finishedItems = finished.flatMap(({ agentId, threadId, messageId }) => {
    const agent = findAgent(agentId);
    const thread = chats[agentId]?.threads.find(({ id }) => id === threadId);
    const message = thread?.messages.find(({ id }) => id === messageId);
    const text = message?.text.replaceAll('**', '');
    return agent && text ? [{ agent, threadId, messageId, text }] : [];
  });

  const presence = useDockPresence();
  const idle = useIdle(
    presence.present ||
      nearStrip ||
      edgeDrag.dragging ||
      openAgentId !== null ||
      finishedItems.length > 0,
  );
  const tucked = !enabled || (autoHide && idle);
  const documentFocused = useDocumentFocused();
  const ambientMotion =
    presence.pointerInside ||
    edgeDrag.dragging ||
    (openAgentId !== null && documentFocused);

  useLayoutEffect(() => scene.mount(), [scene]);
  useLayoutEffect(
    () => scene.syncSeats(seatIds ? seatIds.split(' ') : []),
    [scene, seatIds],
  );
  useLayoutEffect(() => {
    if (openAgentId) scene.openChat(openAgentId);
    else scene.closeChat();
  }, [scene, openAgentId]);
  useLayoutEffect(() => scene.setTucked(tucked), [scene, tucked]);

  const askedAgent = findAgent(screenAsk.ask?.agentId ?? null);

  return (
    <AmbientMotionContext value={ambientMotion}>
      <div
        ref={area}
        inert={!enabled}
        className={`pointer-events-none absolute inset-0 z-30 overflow-clip font-reading tracking-[0.01rem] ${overlay ? '' : 'max-md:hidden'}`}
      >
        {autoHide && (
          <EdgeStrip
            scene={scene}
            edge={edge}
            top={top + (PANEL_HEIGHT * fit.scale) / 2}
            shown={enabled && tucked}
            asks={seated.some(
              ({ id }) => chats[id]?.status === AgentStatus.Waiting,
            )}
            onNearChange={setNearStrip}
            onShow={() =>
              seatElements.current
                .values()
                .next()
                .value?.querySelector('button')
                ?.focus({ preventScroll: true })
            }
          />
        )}
        <div
          ref={frame}
          style={{
            top,
            [edge]: 0,
            width: STAGE_WIDTH,
            height: PANEL_HEIGHT,
            scale: fit.scale,
            transformOrigin: `${edge} top`,
          }}
          className='absolute'
          onPointerDownCapture={markPressInside}
          onKeyDown={(event) => {
            const inMenu =
              event.target instanceof Node &&
              !event.currentTarget.contains(event.target);
            if (event.key !== 'Escape' || !openAgentId || inMenu) return;
            event.preventDefault();
            closeChatToSeat();
          }}
          {...presence.listeners}
        >
          <div
            ref={scene.refs.stage}
            className={styles.stage}
            data-edge={edge}
            data-dragging={edgeDrag.dragging ? '' : undefined}
            data-still={ambientMotion ? undefined : ''}
          >
            <DockLiquid scene={scene} onHandlePress={edgeDrag.start} />

            <ContextMenu>
              <ContextMenuTrigger
                ref={scene.refs.hitArea}
                aria-hidden
                data-dock-look
                style={{ left: DOCK_LEFT, width: DOCK_WIDTH }}
                className='pointer-events-auto absolute'
              />
              <FrostedContextMenuContent>
                <ContextMenuItem onClick={openSettings}>
                  <DockIcon name='settings' />
                  {t('settings')}
                </ContextMenuItem>
                <ContextMenuItem onClick={hideDock}>
                  <DockIcon name='eye-off' />
                  {t('hide')}
                </ContextMenuItem>
              </FrostedContextMenuContent>
            </ContextMenu>

            <nav aria-label={t('label')} data-dock-look>
              <div
                ref={scene.refs.seatScroll}
                className={`${styles.seatScroll} ${styles.fades}`}
                style={{ left: DOCK_LEFT, width: DOCK_WIDTH }}
                onScroll={scene.followScroll}
              >
                <div ref={scene.refs.seatList} className={styles.seatList}>
                  {seated.map((agent) => (
                    <DockSeat
                      key={agent.id}
                      ref={(element) => {
                        if (!element) return;
                        seatElements.current.set(agent.id, element);
                        const detach = scene.attachSeat(agent.id, element);
                        return () => {
                          detach();
                          seatElements.current.delete(agent.id);
                        };
                      }}
                      agent={agent}
                      status={chats[agent.id]!.status}
                      unread={unread[agent.id] ?? 0}
                      open={openAgentId === agent.id}
                      dragged={seatDrag.draggedId === agent.id}
                      actions={actionsFor(agent.id)}
                      onPress={(event) => seatDrag.press(agent.id, event)}
                      onToggle={() => {
                        if (seatDrag.takeClick()) return;
                        if (openAgentId === agent.id) closeChatToSeat();
                        else dispatch(chatOpened(agent.id));
                      }}
                      onHideDock={hideDock}
                    />
                  ))}
                </div>
              </div>
              <div
                ref={scene.refs.addSeat}
                style={{ left: DOCK_LEFT + DOCK_PAD }}
                className={styles.seat}
              >
                <AddAgentMenu
                  agents={agents.filter(({ id }) => !seats.includes(id))}
                  edge={edge}
                  onAdd={(id) => dispatch(seatAdded(id))}
                  onOpenSettings={openSettings}
                />
              </div>
            </nav>

            <DockShelf
              scene={scene}
              items={finishedItems}
              hidden={openAgentId !== null}
              onOpen={({ agent, threadId }) => {
                dispatch(
                  agentsSlice.actions.threadOpened({
                    agentId: agent.id,
                    threadId,
                  }),
                );
                dispatch(chatOpened(agent.id));
              }}
              onExpired={(id) => dispatch(replyDismissed(id))}
            />

            <section
              ref={scene.refs.panel}
              inert={openAgentId === null}
              aria-label={
                shownAgent && t('chatWith', { name: shownAgent.name })
              }
              style={{
                left: DOCK_LEFT - PANEL_GAP - PANEL_WIDTH,
                width: PANEL_WIDTH,
                height: PANEL_HEIGHT,
              }}
              className={styles.panel}
            >
              {shownAgent && shownChat && (
                <DockChat
                  key={shownAgent.id}
                  agent={shownAgent}
                  chat={shownChat}
                  open={openAgentId !== null}
                  pinned={pinned}
                  actions={actionsFor(shownAgent.id)}
                  onPinnedChange={setPinned}
                  onClose={closeChatToSeat}
                />
              )}
            </section>
          </div>
        </div>
      </div>
      {screenAsk.failed && (
        <CaptureFailure onDismiss={screenAsk.dismissFailure} />
      )}
      {screenAsk.ask && askedAgent && (
        <ScreenAsk
          agents={agents}
          agent={askedAgent}
          picture={screenAsk.ask.frame.image}
          onReady={() => overlay?.revealScreenAsk()}
          onClose={screenAsk.finish}
          onSent={(agentId) => {
            screenAsk.finish();
            dispatch(chatOpened(agentId));
          }}
        />
      )}
    </AmbientMotionContext>
  );
};
