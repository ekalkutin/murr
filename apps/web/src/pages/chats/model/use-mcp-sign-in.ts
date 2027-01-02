import { useState } from 'react';

import {
  ChatCommand,
  ChatsErrorCode,
  machineIdOfMcpReturn,
  McpLimits,
  mcpReturnSchema,
  type McpReturnDto,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';

import { refusalCode } from './agent-requests';
import { isSignedIn } from './mcp-server-state';
import { saveStartedMcpSignIn } from './started-mcp-sign-in';
import { useChats } from './use-chats';

export type McpReturnWay = McpReturnDto['to'];

type Step =
  | { name: 'starting' }
  /** The service wants an app that the user has registered there. */
  | { name: 'app'; way: McpReturnWay }
  /** The page of the service is opened by the user and returns to the machine. */
  | { name: 'page'; url: string };

/** `null` where a service could not return to: over plain HTTP or in Desktop. */
const webReturn = (): McpReturnDto | null =>
  mcpReturnSchema.safeParse({ to: 'web', origin: window.location.origin })
    .data ?? null;

const WEB_PAGE = /^https?:\/\//i;

export const useMcpSignIn = (
  machineId: string,
  agentId: string,
  server: McpServerDto,
) => {
  const { askMachine, storage } = useChats();
  const [step, setStep] = useState<Step | null>(null);
  const [failure, setFailure] = useState<ChatsErrorCode | null>(null);
  const { id: serverId } = server;

  // The machine finishes a sign-in by itself if the browser is on it.
  if (step && isSignedIn(server)) setStep(null);
  if (failure && isSignedIn(server)) setFailure(null);

  const start = async (way: McpReturnWay): Promise<void> => {
    const back =
      (way === 'web' && webReturn()) || ({ to: 'loopback' } as const);
    setStep({ name: 'starting' });
    setFailure(null);
    try {
      const { url } = await askMachine(machineId, ChatCommand.StartMcpSignIn, {
        serverId,
        return: back,
      });
      if (!WEB_PAGE.test(url)) {
        setStep(null);
        return setFailure(ChatsErrorCode.McpSignInUnsupported);
      }
      if (back.to === 'loopback') return setStep({ name: 'page', url });
      saveStartedMcpSignIn(storage, url, { agentId, serverId });
      window.location.assign(url);
    } catch (error) {
      setStep(null);
      const code = refusalCode(error);
      if (code === ChatsErrorCode.McpAppNeeded)
        setStep({ name: 'app', way: back.to });
      else setFailure(code);
    }
  };

  /** Takes the address of the last page, the user copies it there. */
  const finish = async (address: string): Promise<McpServerDto | null> => {
    const query = address.trim().split('#')[0]!.split('?')[1] ?? '';
    setFailure(null);
    if (
      machineIdOfMcpReturn(query) !== machineId ||
      query.length > McpLimits.returnMaxLength
    ) {
      setFailure(ChatsErrorCode.McpSignInUnknown);
      return null;
    }
    try {
      const finished = await askMachine(
        machineId,
        ChatCommand.FinishMcpSignIn,
        { query },
      );
      return finished.server;
    } catch (error) {
      setFailure(refusalCode(error));
      return null;
    }
  };

  return {
    step,
    failure,
    hasWebReturn: webReturn() !== null,
    start,
    finish,
    enterApp: (way: McpReturnWay) => {
      setFailure(null);
      setStep({ name: 'app', way });
    },
    cancel: () => {
      setStep(null);
      setFailure(null);
    },
  };
};
export type McpSignIn = ReturnType<typeof useMcpSignIn>;
