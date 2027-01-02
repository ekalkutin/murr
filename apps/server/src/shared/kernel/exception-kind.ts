export const ExceptionKind = {
  InvalidInput: 'invalid-input',
  Unauthenticated: 'unauthenticated',
  Forbidden: 'forbidden',
  NotFound: 'not-found',
  Conflict: 'conflict',
  RuleViolated: 'rule-violated',
  TooManyRequests: 'too-many-requests',
  Unavailable: 'unavailable',
} as const;
export type ExceptionKind = (typeof ExceptionKind)[keyof typeof ExceptionKind];
