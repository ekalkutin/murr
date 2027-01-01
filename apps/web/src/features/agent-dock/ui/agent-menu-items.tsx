import type React from 'react';

import {
  ContextMenuItem,
  ContextMenuSeparator,
} from '@murr/ui/primitives/context-menu';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@murr/ui/primitives/dropdown-menu';

import { useMessages } from '../../../shared/i18n';
import { DockIcon } from '../../../shared/ui/dock-icons';

export type AgentActions = {
  openInMain: () => void;
  /** Missing where the screen cannot be captured. */
  askScreen?: () => void;
  remove: () => void;
};

type Props = {
  menu: 'context' | 'dropdown';
  actions: AgentActions;
};

export const AgentMenuItems: React.FC<Props> = (props) => {
  const { menu, actions } = props;
  const t = useMessages('agentDock');
  const Item = menu === 'context' ? ContextMenuItem : DropdownMenuItem;
  const Separator =
    menu === 'context' ? ContextMenuSeparator : DropdownMenuSeparator;

  return (
    <>
      <Item onClick={actions.openInMain}>
        <DockIcon name='maximize-2' />
        {t('openInMain')}
      </Item>
      {actions.askScreen && (
        <Item onClick={actions.askScreen}>
          <DockIcon name='scan' />
          {t('askScreen')}
        </Item>
      )}
      <Separator />
      <Item onClick={actions.remove}>
        <DockIcon name='panel-right' />
        {t('remove')}
      </Item>
    </>
  );
};
