import { Injectable } from '@nestjs/common';

import { PermissionMode } from '@murr/contracts/server/agents';
import { RuntimeKind } from '@murr/contracts/server/machines';

import { murrProgram } from '../../../../shared/murr-program.js';
import { AcpLauncher } from '../acp/acp-launcher.js';
import { AdapterStore } from '../acp/adapter-store.js';
import { CODEX_ADAPTER } from '../acp/adapters.js';
import { ASK_USER_COMMAND, ASK_USER_SERVER } from '../ask-user/ask-user.js';
import { Executables } from '../cli/executables.js';

/** Сколько бы пользователь ни думал над ответом, вызов не должен оборваться. */
const ANSWER_TIMEOUT_SECONDS = 30 * 24 * 60 * 60;

@Injectable()
export class CodexLauncher extends AcpLauncher {
  public override readonly kind = RuntimeKind.Codex;
  protected override readonly command = 'codex';
  protected override readonly adapter = CODEX_ADAPTER;
  protected override readonly cliPathVariable = 'CODEX_PATH';
  protected override readonly profile = {
    permissionModes: {
      // `workspace-write` менял бы файлы в папке агента без вопроса.
      [PermissionMode.Ask]: 'read-only',
      [PermissionMode.Auto]: 'agent',
    },
    appliesModeToNextRun: true,
    setup: {
      mcpServers: [
        {
          type: 'stdio' as const,
          name: ASK_USER_SERVER,
          ...murrProgram(ASK_USER_COMMAND),
        },
      ],
    },
  };
  protected override readonly environment = {
    CODEX_CONFIG: JSON.stringify({
      mcp_servers: {
        [ASK_USER_SERVER]: {
          tool_timeout_sec: ANSWER_TIMEOUT_SECONDS,
          default_tools_approval_mode: 'approve',
        },
      },
    }),
  };

  constructor(executables: Executables, adapters: AdapterStore) {
    super(executables, adapters);
  }
}
