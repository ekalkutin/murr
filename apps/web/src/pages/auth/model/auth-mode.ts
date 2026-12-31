export const AuthMode = {
  SignIn: 'sign-in',
  SignUp: 'sign-up',
} as const;
export type AuthMode = (typeof AuthMode)[keyof typeof AuthMode];
