import type React from 'react';

import { FrostedContextMenuContent } from '@murr/ui/components/frosted-menu';
import {
  ContextMenu,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@murr/ui/primitives/context-menu';

import {
  AgentAvatar,
  AgentBadge,
  AgentStatus,
  BadgeKind,
  type Agent,
  type Badge,
} from '../../../entities/agent';
import { useMessages } from '../../../shared/i18n';
import { DockIcon } from '../../../shared/ui/dock-icons';
import { agentMoods } from '../lib/agent-moods';
import { DOCK_PAD } from '../lib/dock-geometry';

import styles from './agent-dock.module.css';
import { AgentMenuItems, type AgentActions } from './agent-menu-items';

const badgeOf = (status: AgentStatus, unread: number): Badge | null => {
  if (status === AgentStatus.Waiting) return { kind: BadgeKind.Waiting };
  if (status === AgentStatus.Working) return { kind: BadgeKind.Working };
  return unread > 0 ? { kind: BadgeKind.Unread, count: unread } : null;
};

type Props = {
  ref: React.Ref<HTMLDivElement>;
  agent: Agent;
  status: AgentStatus;
  unread: number;
  open: boolean;
  dragged: boolean;
  actions: AgentActions;
  onPress: (event: React.PointerEvent<HTMLElement>) => void;
  onToggle: () => void;
  onHideDock: () => void;
};

export const DockSeat: React.FC<Props> = (props) => {
  const { ref, agent, status, unread, open, dragged } = props;
  const { actions, onPress, onToggle, onHideDock } = props;
  const t = useMessages('agentDock');

  const label = [
    t('chatWith', { name: agent.name }),
    status === AgentStatus.Working && t('working'),
    status === AgentStatus.Waiting && t('waiting'),
    unread > 0 && t('unread', { count: unread }),
  ].filter(Boolean);

  return (
    <div
      ref={ref}
      className={styles.seat}
      style={{ left: DOCK_PAD }}
      data-dragging={dragged ? '' : undefined}
    >
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <button
              type='button'
              className={`${styles.seatButton} ${styles.round}`}
              aria-label={label.join(', ')}
              aria-pressed={open}
              onPointerDown={onPress}
              onClick={onToggle}
            />
          }
        >
          <span className='relative grid place-items-center'>
            <AgentAvatar
              agent={agent}
              mood={agentMoods[status]}
              workingFaces
              size={40}
            />
            <AgentBadge badge={badgeOf(status, unread)} />
          </span>
        </ContextMenuTrigger>
        <FrostedContextMenuContent>
          <AgentMenuItems menu='context' actions={actions} />
          <ContextMenuItem onClick={onHideDock}>
            <DockIcon name='eye-off' />
            {t('hide')}
          </ContextMenuItem>
        </FrostedContextMenuContent>
      </ContextMenu>
    </div>
  );
};
