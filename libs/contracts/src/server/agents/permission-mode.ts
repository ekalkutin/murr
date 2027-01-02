/** How an agent gets a permission for what may change files or run commands. */
export const PermissionMode = {
  /** The user answers every request. */
  Ask: 'ask',
  /** The runtime decides itself and asks only about what it finds unsafe. */
  Auto: 'auto',
} as const;
export type PermissionMode =
  (typeof PermissionMode)[keyof typeof PermissionMode];
