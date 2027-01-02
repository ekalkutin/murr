import type React from 'react';
import { useState } from 'react';
import { Navigate } from 'react-router';

import { MCP_CALLBACK_PATH } from '@murr/contracts/daemon/chats';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';
import { CommandBlock } from '../../../shared/ui';
import { getMcpReturn } from '../model/mcp-return';

/** For a browser that has not started the sign-in: only the user may move it. */
export const McpReturnAddress: React.FC = () => {
  const t = useMessages('agentMcp');
  const [query] = useState(getMcpReturn);

  if (!query) return <Navigate to={Routes.Home} replace />;
  return (
    <div className='flex min-h-0 flex-1 overflow-y-auto p-4'>
      <title>{pageTitle(t('returnElsewhereTitle'))}</title>
      <div className='m-auto flex w-full max-w-md flex-col gap-3'>
        <h2 className='text-xl/7 font-semibold'>{t('returnElsewhereTitle')}</h2>
        <p className='text-[15px]/5.5 text-muted-foreground'>
          {t('returnElsewhereText')}
        </p>
        <CommandBlock
          command={`${window.location.origin}${MCP_CALLBACK_PATH}?${query}`}
          copyLabel={t('copyAddress')}
        />
      </div>
    </div>
  );
};
