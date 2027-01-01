import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { agentsSlice } from '../../../entities/agent';

import { readDockPreferences, type DockPreferences } from './dock-storage';

export type FinishedReply = {
  messageId: string;
  agentId: string;
  threadId: string;
};

export type AgentDockState = {
  preferences: DockPreferences;
  openAgentId: string | null;
  /** Number of new replies by agent. */
  unread: Record<string, number>;
  finished: FinishedReply[];
};

const without = <T>(items: T[], removed: T) =>
  items.filter((item) => item !== removed);

export const agentDockSlice = createSlice({
  name: 'agentDock',
  initialState: (): AgentDockState => ({
    preferences: readDockPreferences(),
    openAgentId: null,
    unread: { vera: 2 },
    finished: [],
  }),
  reducers: {
    preferencesChanged: (
      state,
      { payload }: PayloadAction<Partial<DockPreferences>>,
    ) => {
      Object.assign(state.preferences, payload);
      if (!state.preferences.enabled) state.openAgentId = null;
    },
    seatAdded: ({ preferences }, { payload: id }: PayloadAction<string>) => {
      if (!preferences.seats.includes(id)) preferences.seats.push(id);
    },
    seatRemoved: (state, { payload: id }: PayloadAction<string>) => {
      state.preferences.seats = without(state.preferences.seats, id);
      if (state.openAgentId === id) state.openAgentId = null;
    },
    chatOpened: (state, { payload: id }: PayloadAction<string>) => {
      const { seats } = state.preferences;
      if (!seats.includes(id)) seats.push(id);
      state.openAgentId = id;
      delete state.unread[id];
      state.finished = state.finished.filter(({ agentId }) => agentId !== id);
    },
    chatClosed: (state) => {
      state.openAgentId = null;
    },
    replyDismissed: (state, { payload: id }: PayloadAction<string>) => {
      state.finished = state.finished.filter(
        ({ messageId }) => messageId !== id,
      );
    },
  },
  extraReducers: (builder) => {
    builder.addCase(agentsSlice.actions.replyFinished, (state, { payload }) => {
      const { agentId } = payload;
      if (state.openAgentId === agentId) return;
      state.unread[agentId] = (state.unread[agentId] ?? 0) + 1;
      state.finished.push(payload);
    });
  },
  selectors: {
    selectDock: (state) => state,
    selectDockPreferences: (state) => state.preferences,
  },
});

export const { selectDock, selectDockPreferences } = agentDockSlice.selectors;
