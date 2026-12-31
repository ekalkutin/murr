export const Routes = {
  Home: '/',
  SignIn: '/sign-in',
  SignUp: '/sign-up',
} as const;
export type Route = (typeof Routes)[keyof typeof Routes];
