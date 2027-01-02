export const Routes = {
  Home: '/',
  SignIn: '/sign-in',
  SignUp: '/sign-up',
  Chats: '/chats',
  NewChat: '/chats/:agentId/new',
  AgentMemory: '/chats/:agentId/memory',
  Chat: '/chats/:agentId/:chatId',
  AllChats: '/threads',
  ChatInAllChats: '/threads/:agentId/:chatId',
  Agents: '/agents',
  NewAgent: '/agents/new',
  EditAgent: '/agents/:agentId/edit',
  Machines: '/machines',
  Settings: '/settings',
  GeneralSettings: '/settings/general',
  AccountSettings: '/settings/account',
} as const;
export type Route = (typeof Routes)[keyof typeof Routes];
