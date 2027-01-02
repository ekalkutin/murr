import type React from 'react';

import { ScenarioSwitcher } from '../mock/scenario-switcher';

import { ChatsLoader } from './chats-loader';

export const ChatsPage: React.FC = () => {
  return (
    <ChatsLoader headerActions={import.meta.env.DEV && <ScenarioSwitcher />} />
  );
};
