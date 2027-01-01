import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import {
  AgentStatus,
  MAIN_THREAD_ID,
  MessageAuthor,
  type Agent,
  type AgentChat,
  type AgentThread,
} from './agent';
import { mockAgents, mockStatuses, mockThreads } from './mock-agents';

type AgentsState = {
  agents: Agent[];
  chats: Record<string, AgentChat>;
};

type ThreadRef = { agentId: string; threadId: string };

const emptyThread = (id: string, title: string | null): AgentThread => ({
  id,
  title,
  messages: [],
  draft: '',
  updatedAt: Date.now(),
});

const initialState: AgentsState = {
  agents: mockAgents,
  chats: Object.fromEntries(
    mockAgents.map(({ id }) => [
      id,
      {
        status: mockStatuses[id] ?? AgentStatus.Idle,
        threads: mockThreads[id] ?? [emptyThread(MAIN_THREAD_ID, null)],
        openThreadId: MAIN_THREAD_ID,
      },
    ]),
  ),
};

const findThread = (state: AgentsState, { agentId, threadId }: ThreadRef) =>
  state.chats[agentId]?.threads.find(({ id }) => id === threadId);

export const agentsSlice = createSlice({
  name: 'agents',
  initialState,
  reducers: {
    threadOpened: (state, { payload }: PayloadAction<ThreadRef>) => {
      const chat = state.chats[payload.agentId];
      if (chat) chat.openThreadId = payload.threadId;
    },
    threadStarted: (
      state,
      { payload }: PayloadAction<ThreadRef & { title: string }>,
    ) => {
      const chat = state.chats[payload.agentId];
      if (!chat) return;
      chat.threads.push(emptyThread(payload.threadId, payload.title));
      chat.openThreadId = payload.threadId;
    },
    draftChanged: (
      state,
      { payload }: PayloadAction<ThreadRef & { draft: string }>,
    ) => {
      const thread = findThread(state, payload);
      if (thread) thread.draft = payload.draft;
    },
    messageSent: (
      state,
      {
        payload,
      }: PayloadAction<
        ThreadRef & { id: string; text: string; image?: string }
      >,
    ) => {
      const { agentId, id, text, image } = payload;
      const chat = state.chats[agentId];
      const thread = findThread(state, payload);
      if (!chat || !thread) return;
      thread.messages.push({ id, author: MessageAuthor.User, text, image });
      thread.updatedAt = Date.now();
      if (!image) thread.draft = '';
      chat.status = AgentStatus.Working;
    },
    replyUpdated: (
      state,
      { payload }: PayloadAction<ThreadRef & { id: string; text: string }>,
    ) => {
      const { id, text } = payload;
      const messages = findThread(state, payload)?.messages;
      const reply = messages?.find((message) => message.id === id);
      if (reply) reply.text = text;
      else messages?.push({ id, author: MessageAuthor.Agent, text });
    },
    replyFinished: (
      state,
      { payload }: PayloadAction<ThreadRef & { messageId: string }>,
    ) => {
      const chat = state.chats[payload.agentId];
      if (chat) chat.status = AgentStatus.Idle;
    },
  },
  selectors: {
    selectAgents: (state) => state.agents,
    selectAgentChats: (state) => state.chats,
  },
});

export const { selectAgents, selectAgentChats } = agentsSlice.selectors;
