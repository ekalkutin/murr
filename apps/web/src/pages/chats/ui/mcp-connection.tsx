import React, { useState } from 'react';

import {
  ChatsErrorCode,
  McpConnectionType,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';
import { Notice } from '@murr/ui/components/notice';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import {
  isSignedIn,
  mcpServerState,
  McpServerState,
} from '../model/mcp-server-state';
import type { McpServers } from '../model/use-mcp-servers';
import { useMcpSignIn } from '../model/use-mcp-sign-in';

import { ForeignText } from './foreign-text';
import { McpAppForm } from './mcp-app-form';
import { McpSignInPage } from './mcp-sign-in-page';
import { McpStateNote } from './mcp-state-note';
import { useMcpReason } from './use-mcp-reason';

type Props = {
  machine: { id: string; name: string };
  agentId: string;
  server: McpServerDto;
  mcp: McpServers;
  isOnline: boolean;
  /** An address pasted here may have finished the sign-in to another server. */
  onSignedIn: (serverId: string) => void;
};

const TEXTS = {
  [McpServerState.SignInNeeded]: 'signInNeededText',
  [McpServerState.KeyRefused]: 'keyRefusedText',
  [McpServerState.CommandNotFound]: 'commandNotFoundText',
  [McpServerState.Failed]: 'failedText',
  [McpServerState.Unreachable]: 'unreachableText',
} as const;

/** Whether the server works and what to do if it does not. */
export const McpConnection: React.FC<Props> = (props) => {
  const { machine, agentId, server, mcp, isOnline, onSignedIn } = props;
  const t = useMessages('agentMcp');
  const reasonOf = useMcpReason();
  const signIn = useMcpSignIn(machine.id, agentId, server);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [refusal, setRefusal] = useState<ChatsErrorCode | null>(null);
  const answer = mcp.answerOf(server);
  const state = mcpServerState(server, answer);
  const { connection } = server;
  const { step } = signIn;
  const needsSignIn = state === McpServerState.SignInNeeded;
  const failure = signIn.failure ?? refusal;

  const explanation = (): string | null => {
    if (answer && 'refusal' in answer) return reasonOf(answer.refusal);
    return state in TEXTS
      ? t(TEXTS[state as keyof typeof TEXTS], { machine: machine.name })
      : null;
  };
  const text = explanation();

  const signOut = async () => {
    setIsSigningOut(true);
    setRefusal(await mcp.signOut(server.id));
    setIsSigningOut(false);
  };

  const renderSignIn = () => {
    if (step?.name === 'app')
      return (
        <McpAppForm
          server={server}
          way={step.way}
          isOnline={isOnline}
          onSave={mcp.save}
          onSaved={() => void signIn.start(step.way)}
          onCancel={signIn.cancel}
        />
      );
    if (step?.name === 'page')
      return (
        <McpSignInPage
          url={step.url}
          isOnline={isOnline}
          onFinish={async (address) => {
            const finished = await signIn.finish(address);
            if (finished) onSignedIn(finished.id);
          }}
          onCancel={signIn.cancel}
        />
      );
    const isStarting = step?.name === 'starting';
    const isReturnRefused = signIn.failure === ChatsErrorCode.McpReturnRefused;
    const hasApp =
      connection.type === McpConnectionType.Url && connection.app !== null;
    return (
      <React.Fragment>
        <div className='flex flex-wrap gap-2'>
          <Button
            size='sm'
            variant={isReturnRefused ? 'secondary' : 'default'}
            className='pointer-coarse:h-9'
            disabled={!isOnline || isStarting}
            onClick={() => void signIn.start('web')}
          >
            {t(isStarting ? 'signInStarting' : 'signIn')}
          </Button>
          {signIn.hasWebReturn && (
            <Button
              variant={isReturnRefused ? 'default' : 'secondary'}
              size='sm'
              className='pointer-coarse:h-9'
              disabled={!isOnline || isStarting}
              onClick={() => void signIn.start('loopback')}
            >
              {t('signInOtherWay')}
            </Button>
          )}
          {hasApp && (
            <Button
              variant='ghost'
              size='sm'
              className='pointer-coarse:h-9'
              disabled={isStarting}
              onClick={() =>
                signIn.enterApp(signIn.hasWebReturn ? 'web' : 'loopback')
              }
            >
              {t('changeApp')}
            </Button>
          )}
        </div>
        {signIn.hasWebReturn && !isReturnRefused && (
          <p className='text-[13px]/4.5 text-muted-foreground'>
            {t('otherWayHint')}
          </p>
        )}
      </React.Fragment>
    );
  };

  return (
    <div className='flex flex-col gap-3 rounded-xl border border-border p-4'>
      <div className='flex min-h-7 flex-wrap items-center gap-x-4 gap-y-2'>
        <div role='status' className='flex flex-1 flex-wrap gap-x-3'>
          <McpStateNote state={state} className='text-[15px]/5.5 font-medium' />
          {isSignedIn(server) && (
            <span className='text-[13px]/5.5 text-muted-foreground'>
              {t('signedIn')}
            </span>
          )}
        </div>
        <div className='flex gap-1'>
          {isSignedIn(server) && (
            <Button
              variant='ghost'
              size='sm'
              className='text-muted-foreground pointer-coarse:h-9'
              disabled={!isOnline || isSigningOut}
              onClick={() => void signOut()}
            >
              {t('signOut')}
            </Button>
          )}
          {!needsSignIn && (
            <Button
              variant='secondary'
              size='sm'
              className='pointer-coarse:h-9'
              disabled={!isOnline || state === McpServerState.Checking}
              onClick={() => mcp.check(server)}
            >
              {t('check')}
            </Button>
          )}
        </div>
      </div>
      {text && !step && (
        <p className='text-[13px]/5 text-description'>{text}</p>
      )}
      {answer && 'details' in answer && answer.details && (
        <div className='overflow-hidden rounded-md bg-muted'>
          <ForeignText label={t('details')} text={answer.details} />
        </div>
      )}
      {failure && <Notice variant='destructive'>{reasonOf(failure)}</Notice>}
      {needsSignIn && renderSignIn()}
    </div>
  );
};
