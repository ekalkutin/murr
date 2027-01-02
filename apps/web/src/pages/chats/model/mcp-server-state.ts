import {
  McpCheckResult,
  McpConnectionType,
  McpSignInStatus,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';

import type { McpCheckAnswer } from './mcp-checks';

export const McpServerState = {
  Checking: 'checking',
  ...McpCheckResult,
} as const;
export type McpServerState =
  (typeof McpServerState)[keyof typeof McpServerState];

export const isSignedIn = ({ connection }: McpServerDto): boolean =>
  connection.type === McpConnectionType.Url &&
  connection.signIn === McpSignInStatus.SignedIn;

export const mcpServerState = (
  { connection }: McpServerDto,
  answer: McpCheckAnswer | null,
): McpServerState => {
  if (
    connection.type === McpConnectionType.Url &&
    connection.signIn === McpSignInStatus.Needed
  )
    return McpServerState.SignInNeeded;
  if (!answer) return McpServerState.Checking;
  return 'refusal' in answer ? McpServerState.Failed : answer.result;
};
