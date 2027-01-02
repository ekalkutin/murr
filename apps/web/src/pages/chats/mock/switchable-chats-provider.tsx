import type React from 'react';

import { ChatsProvider } from '../ui/chats-provider';
import { MachineChatsProvider } from '../ui/machine-chats-provider';

import { useMockSession, type MockSession } from './mock-session';
import { useMockSource } from './use-mock-source';

type Props = {
  children: React.ReactNode;
};

const MockChatsProvider: React.FC<Props & { session: MockSession }> = (
  props,
) => {
  const { session, children } = props;

  return (
    <ChatsProvider source={useMockSource(session)}>{children}</ChatsProvider>
  );
};

/** Real chats until the developer picks a scenario. */
export const SwitchableChatsProvider: React.FC<Props> = (props) => {
  const { children } = props;
  const session = useMockSession();

  return session ? (
    <MockChatsProvider key={session.id} session={session}>
      {children}
    </MockChatsProvider>
  ) : (
    <MachineChatsProvider>{children}</MachineChatsProvider>
  );
};
