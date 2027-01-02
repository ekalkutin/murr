import React, { useEffect, useState } from 'react';
import { generatePath, Link, Navigate, useNavigate } from 'react-router';

import {
  ChatCommand,
  machineIdOfMcpReturn,
  type ChatsErrorCode,
} from '@murr/contracts/daemon/chats';
import { LinkStatus } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';
import { Spinner } from '@murr/ui/primitives/spinner';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';
import { PageHeader, PagePanel } from '../../../shared/ui';
import { refusalCode } from '../model/agent-requests';
import { initialMachineChats, isOnline } from '../model/machine-chats';
import { forgetMcpReturn, getMcpReturn } from '../model/mcp-return';
import {
  dropStartedMcpSignIn,
  startedMcpSignIn,
} from '../model/started-mcp-sign-in';
import { useChatsState } from '../model/use-chats';

import { McpReturnAddress } from './mcp-return-address';
import { OfflineState } from './offline-state';
import { ScreenState } from './screen-state';
import { useMcpReason } from './use-mcp-reason';

/** Passes the answer of a sign-in page on to the machine that waits for it. */
export const McpReturnPage: React.FC = () => {
  const { agents, hasFailed, retry, machines, storage } = useChatsState();
  const { askMachine, reconnect } = useChatsState();
  const navigate = useNavigate();
  const t = useMessages('agentMcp');
  const chats = useMessages('chats');
  const reasonOf = useMcpReason();
  const [query] = useState(getMcpReturn);
  const [started] = useState(() => query && startedMcpSignIn(storage, query));
  const [failure, setFailure] = useState<ChatsErrorCode | null>(null);
  const machineId = query && machineIdOfMcpReturn(query);
  const machine = agents?.find(
    (agent) => agent.machine?.id === machineId,
  )?.machine;
  const state = (machineId && machines[machineId]) || initialMachineChats;
  const isConnected = isOnline(state);

  useEffect(() => {
    if (!isConnected || !machineId || !query || !started) return;
    const controller = new AbortController();
    const finish = async () => {
      try {
        const { server } = await askMachine(
          machineId,
          ChatCommand.FinishMcpSignIn,
          { query },
          controller.signal,
        );
        const { agentId } = started;
        await navigate(
          generatePath(Routes.AgentMcp, { agentId, item: server.id }),
          { replace: true },
        );
      } catch (error) {
        setFailure(refusalCode(error));
      }
      forgetMcpReturn();
      dropStartedMcpSignIn(storage);
    };
    void finish();
    return () => controller.abort();
  }, [isConnected, machineId, query, started, askMachine, navigate, storage]);

  const renderContent = () => {
    if (!query) return <Navigate to={Routes.Chats} replace />;
    if (!started) return <McpReturnAddress />;
    if (failure)
      return (
        <ScreenState
          title={t('returnFailedTitle')}
          action={
            <Button
              nativeButton={false}
              render={
                <Link
                  replace
                  to={generatePath(Routes.AgentMcp, {
                    agentId: started.agentId,
                    item: started.serverId,
                  })}
                />
              }
            >
              {t('toServer')}
            </Button>
          }
        >
          {reasonOf(failure)}
        </ScreenState>
      );
    if (!agents && hasFailed)
      return (
        <ScreenState
          title={chats('loadFailedTitle')}
          action={<Button onClick={retry}>{chats('retry')}</Button>}
        >
          {chats('loadFailedText')}
        </ScreenState>
      );
    if (agents && !machine)
      return (
        <ScreenState title={t('returnFailedTitle')}>
          {t('foreignMachine')}
        </ScreenState>
      );
    if (machine && state.link.status === LinkStatus.Offline)
      return (
        <OfflineState
          machineName={machine.name}
          failure={state.link.failure}
          onRetry={() => reconnect(machine.id)}
        />
      );
    return (
      <ScreenState
        media={<Spinner aria-hidden role={undefined} className='size-6' />}
        title={t('returnTitle')}
      >
        {machine && t('returnText', { machine: machine.name })}
      </ScreenState>
    );
  };

  return (
    <React.Fragment>
      <title>{pageTitle(t('signIn'))}</title>
      <PageHeader>
        <h1 className='truncate text-sm font-medium'>{t('returnTitle')}</h1>
      </PageHeader>
      <PagePanel>{renderContent()}</PagePanel>
    </React.Fragment>
  );
};
