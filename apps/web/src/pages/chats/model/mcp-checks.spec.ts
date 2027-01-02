import { expect, it, vi } from 'vitest';

import {
  ChatsErrorCode,
  McpCheckResult,
  McpConnectionType,
  McpSignInStatus,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';

import { RequestRefusal } from './agent-requests';
import { McpChecks, type McpCheckAnswer } from './mcp-checks';

const WORKS = { result: McpCheckResult.Works, tools: [], details: null };

const serverOf = (
  id: string,
  signIn: McpSignInStatus = McpSignInStatus.NotNeeded,
): McpServerDto => ({
  id,
  name: id,
  agentIds: [],
  connection: {
    type: McpConnectionType.Url,
    url: 'https://a.com',
    query: [],
    headers: [],
    app: null,
    signIn,
  },
});

const create = () => {
  const answers: ((answer: McpCheckAnswer) => void)[] = [];
  const ask = vi.fn(
    (_serverId: string) =>
      new Promise<McpCheckAnswer>((resolve) => answers.push(resolve)),
  );
  return { checks: new McpChecks(ask), ask, answers };
};

it('checks a few servers at once and each of them once', async () => {
  const { checks, ask, answers } = create();
  const servers = ['a', 'b', 'c', 'd'].map((id) => serverOf(id));
  checks.cover(servers);
  checks.cover([...servers]);
  expect(ask.mock.calls.flat()).toEqual(['a', 'b', 'c']);
  answers[0]!(WORKS);
  await vi.waitFor(() => expect(ask).toHaveBeenLastCalledWith('d'));
  expect(ask).toHaveBeenCalledTimes(4);
  expect(McpChecks.answerOf(checks.get(), servers[0]!)).toEqual(WORKS);
});

it('checks a server when the user has signed in, not before', async () => {
  const { checks, ask } = create();
  checks.cover([serverOf('a', McpSignInStatus.Needed)]);
  expect(ask).not.toHaveBeenCalled();
  checks.cover([serverOf('a', McpSignInStatus.SignedIn)]);
  expect(ask).toHaveBeenCalledExactlyOnceWith('a');
});

it('forgets the answer about a connection that has changed', async () => {
  const { checks, answers } = create();
  const server = serverOf('a');
  checks.cover([server]);
  const again = checks.check(server);
  answers[0]!({ refusal: ChatsErrorCode.StorageFailed });
  await Promise.resolve();
  expect(McpChecks.answerOf(checks.get(), server)).toBeNull();
  answers[1]!(WORKS);
  await again;
  expect(McpChecks.answerOf(checks.get(), server)).toEqual(WORKS);
  const signedIn = serverOf('a', McpSignInStatus.SignedIn);
  expect(McpChecks.answerOf(checks.get(), signedIn)).toBeNull();
});

it('tells why the machine refused to check', async () => {
  const checks = new McpChecks(() =>
    Promise.reject(new RequestRefusal(ChatsErrorCode.McpServerNotFound)),
  );
  await checks.check(serverOf('a'));
  expect(McpChecks.answerOf(checks.get(), serverOf('a'))).toEqual({
    refusal: ChatsErrorCode.McpServerNotFound,
  });
});
