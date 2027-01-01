export const WorkspacesErrorCode = {
  WorkspaceNotFound: 'WORKSPACE_NOT_FOUND',
} as const;
export type WorkspacesErrorCode =
  (typeof WorkspacesErrorCode)[keyof typeof WorkspacesErrorCode];
