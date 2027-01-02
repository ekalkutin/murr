import type React from 'react';
import { useMatch } from 'react-router';

import { Routes } from '../../../shared/config';
import { useChats } from '../model/use-chats';
import { useOpenChats } from '../model/use-open-chats';
import { useSelection } from '../model/use-selection';

import { AllChats } from './all-chats';
import { ChatsScreen } from './chats-screen';

type Props = {
  headerActions?: React.ReactNode;
};

export const ChatsView: React.FC<Props> = (props) => {
  const { headerActions } = props;
  const { agents } = useChats();
  const selection = useSelection();
  const { openChats, close } = useOpenChats(selection, agents);
  const isAllChats = useMatch(Routes.AllChats) !== null;

  if (isAllChats) return <AllChats headerActions={headerActions} />;
  return (
    <ChatsScreen
      selection={selection}
      openChats={openChats}
      onCloseChat={close}
      headerActions={headerActions}
    />
  );
};
