import React, { useState } from 'react';

import {
  McpConnectionType,
  type ChatsErrorCode,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { joinCommandLine } from '../lib/command-line';
import { revealHidden } from '../lib/reveal-hidden';
import { McpServerState, mcpServerState } from '../model/mcp-server-state';
import type { McpServers } from '../model/use-mcp-servers';

import { ConfirmDialog } from './confirm-dialog';
import { McpAgents } from './mcp-agents';
import { McpConnection } from './mcp-connection';
import { McpTools } from './mcp-tools';
import { SplitViewPane } from './split-view-pane';
import { useMcpReason } from './use-mcp-reason';

type Props = {
  machine: { id: string; name: string };
  agentId: string;
  server: McpServerDto;
  mcp: McpServers;
  isOnline: boolean;
  linkNotice?: React.ReactNode;
  onBack: () => void;
  onEdit: () => void;
  onOpen: (serverId: string) => void;
};

export const McpDetails: React.FC<Props> = (props) => {
  const { machine, agentId, server, mcp, isOnline } = props;
  const { linkNotice, onBack, onEdit, onOpen } = props;
  const { name, connection } = server;
  const t = useMessages('agentMcp');
  const reasonOf = useMcpReason();
  const [isRemoving, setIsRemoving] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [refusal, setRefusal] = useState<ChatsErrorCode | null>(null);
  const answer = mcp.answerOf(server);
  const works = mcpServerState(server, answer) === McpServerState.Works;

  const remove = async () => {
    setIsPending(true);
    const code = await mcp.remove(server.id);
    setIsPending(false);
    setRefusal(code);
    if (!code) onBack();
  };

  return (
    <SplitViewPane
      title={name}
      backLabel={t('backToServers')}
      onBack={onBack}
      linkNotice={linkNotice}
      footer={
        <React.Fragment>
          <Button
            variant='ghost'
            size='sm'
            className='text-muted-foreground hover:text-destructive'
            disabled={!isOnline}
            onClick={() => {
              setRefusal(null);
              setIsRemoving(true);
            }}
          >
            {t('remove')}
          </Button>
          <Button
            variant='secondary'
            size='sm'
            disabled={!isOnline}
            onClick={onEdit}
          >
            {t('edit')}
          </Button>
        </React.Fragment>
      }
    >
      <div className='flex max-w-xl flex-col gap-5'>
        <div className='flex flex-col gap-1'>
          <h2 className='hidden text-base/6 font-semibold @2xl:block'>
            {name}
          </h2>
          <p className='font-mono text-[13px]/5 wrap-anywhere text-muted-foreground'>
            {revealHidden(
              connection.type === McpConnectionType.Url
                ? connection.url
                : joinCommandLine([connection.command, ...connection.args]),
            )}
          </p>
        </div>
        <McpConnection
          machine={machine}
          agentId={agentId}
          server={server}
          mcp={mcp}
          isOnline={isOnline}
          onSignedIn={onOpen}
        />
        <McpAgents
          machineId={machine.id}
          server={server}
          isOnline={isOnline}
          onAllow={mcp.allow}
        />
        {works && answer && 'tools' in answer && (
          <McpTools tools={answer.tools} />
        )}
      </div>
      <ConfirmDialog
        isOpen={isRemoving}
        onClose={() => setIsRemoving(false)}
        title={t('removeTitle', { name })}
        text={t('removeText')}
        error={refusal && t('notRemoved', { reason: reasonOf(refusal) })}
        cancelLabel={t('cancel')}
        confirmLabel={t('remove')}
        isPending={isPending || !isOnline}
        onConfirm={() => void remove()}
      />
    </SplitViewPane>
  );
};
