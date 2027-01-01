export const Routes = {
  Home: '/',
  SignIn: '/sign-in',
  SignUp: '/sign-up',
  Agents: '/agents',
  Computers: '/computers',
  Settings: '/settings',
  GeneralSettings: '/settings/general',
  DockSettings: '/settings/dock',
  AccountSettings: '/settings/account',
} as const;
export type Route = (typeof Routes)[keyof typeof Routes];
