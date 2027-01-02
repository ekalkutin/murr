import type React from 'react';

import { useMockSession } from '../mock/mock-session';
import { ScenarioSwitcher } from '../mock/scenario-switcher';

import { ChatsLoader } from './chats-loader';

export const ChatsPage: React.FC = () => {
  // The daemon becomes the source here, the rest of the page does not change.
  const { id, scenario, source } = useMockSession();

  return (
    <ChatsLoader
      key={id}
      source={source}
      headerActions={
        import.meta.env.DEV && <ScenarioSwitcher current={scenario} />
      }
    />
  );
};
