export const Routes = {
  Home: '/',
  SignIn: '/sign-in',
  SignUp: '/sign-up',
  Agents: '/agents',
  NewAgent: '/agents/new',
  EditAgent: '/agents/:agentId/edit',
  Machines: '/machines',
  Settings: '/settings',
  GeneralSettings: '/settings/general',
  AccountSettings: '/settings/account',
} as const;
export type Route = (typeof Routes)[keyof typeof Routes];
