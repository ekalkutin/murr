import type { ExpressionId, ShapeId } from '@norbert_bodziony/bloub';

export const MAIN_THREAD_ID = 'main';

export const MessageAuthor = {
  User: 'user',
  Agent: 'agent',
} as const;

export const AgentStatus = {
  Idle: 'idle',
  Working: 'working',
  /** The agent asked a question and cannot continue without the answer. */
  Waiting: 'waiting',
} as const;
export type AgentStatus = (typeof AgentStatus)[keyof typeof AgentStatus];

export const AgentMood = {
  Idle: 'idle',
  Working: 'working',
  Waiting: 'waiting',
  Responded: 'responded',
} as const;
export type AgentMood = (typeof AgentMood)[keyof typeof AgentMood];

export type AgentLook = {
  shape: ShapeId;
  color: string;
  /** The face while nothing happens. */
  expression: ExpressionId;
};

export type Agent = {
  id: string;
  name: string;
  role: string;
  look: AgentLook;
};

export type AgentMessage = {
  id: string;
  author: (typeof MessageAuthor)[keyof typeof MessageAuthor];
  text: string;
  /** Data URL of the picture sent with the message. */
  image?: string;
};

export type AgentThread = {
  id: string;
  /** The main thread has no title of its own. */
  title: string | null;
  messages: AgentMessage[];
  draft: string;
  updatedAt: number;
};

export type AgentChat = {
  status: AgentStatus;
  threads: AgentThread[];
  openThreadId: string;
};
