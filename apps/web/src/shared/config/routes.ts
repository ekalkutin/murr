export const Routes = {
  Home: '/',
  SignIn: '/sign-in',
  SignUp: '/sign-up',
  Chats: '/chats',
  NewChat: '/chats/:agentId/new',
  AgentMemory: '/chats/:agentId/memory',
  AgentSkills: '/chats/:agentId/skills',
  /** `item` is the id of a server or `new`. */
  AgentMcp: '/chats/:agentId/mcp/:item?',
  Chat: '/chats/:agentId/:chatId',
  AllChats: '/threads',
  ChatInAllChats: '/threads/:agentId/:chatId',
  /** Where the sign-in page of an MCP server returns. */
  McpCallback: '/mcp-callback',
  Agents: '/agents',
  NewAgent: '/agents/new',
  EditAgent: '/agents/:agentId/edit',
  Machines: '/machines',
  Settings: '/settings',
  GeneralSettings: '/settings/general',
  AccountSettings: '/settings/account',
} as const;
export type Route = (typeof Routes)[keyof typeof Routes];
