export const AgentsApi = {
  List: '/agents',
  Create: '/agents',
  Update: '/agents/:agentId',
  Delete: '/agents/:agentId',
  AvatarImage: '/agents/avatar-images/:imageId',
} as const;
