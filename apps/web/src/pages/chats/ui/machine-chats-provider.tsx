import type React from 'react';

import { useMachinesSource } from '../model/use-machines-source';

import { ChatsProvider } from './chats-provider';

type Props = {
  children: React.ReactNode;
};

export const MachineChatsProvider: React.FC<Props> = (props) => {
  const { children } = props;

  return <ChatsProvider source={useMachinesSource()}>{children}</ChatsProvider>;
};
