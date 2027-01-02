import { Injectable } from '@nestjs/common';

import { PermissionMode } from '@murr/contracts/server/agents';
import { RuntimeKind } from '@murr/contracts/server/machines';

import { UPDATE_MEMORY_TOOL } from '../../../memory/index.js';
import type { OpenRuntimeSessionOptions } from '../../application/ports/index.js';
import { AcpLauncher } from '../acp/acp-launcher.js';
import { AdapterStore } from '../acp/adapter-store.js';
import { CLAUDE_CODE_ADAPTER } from '../acp/adapters.js';
import { findProjectMcpServers } from '../acp/project-mcp-servers.js';
import { toAcpServers } from '../acp/to-acp-servers.js';
import {
  AGENT_TOOLS_SERVER,
  agentToolsServers,
} from '../agent-tools/agent-tools.js';
import { Executables } from '../cli/executables.js';

/**
 * Такое пробуждение пропало бы вместе с сессией, а её закрывают обновление
 * runtime, перезапуск daemon и сбой. Агент обещал бы то, чего не случится.
 */
const SCHEDULING_TOOLS = [
  'ScheduleWakeup',
  'CronCreate',
  'CronDelete',
  'CronList',
  'RemoteTrigger',
  'Skill(loop)',
  'Skill(schedule)',
];

@Injectable()
export class ClaudeCodeLauncher extends AcpLauncher {
  public override readonly kind = RuntimeKind.ClaudeCode;
  protected override readonly command = 'claude';
  protected override readonly adapter = CLAUDE_CODE_ADAPTER;
  protected override readonly cliPathVariable = 'CLAUDE_CODE_EXECUTABLE';
  protected override readonly profile = {
    permissionModes: {
      [PermissionMode.Ask]: 'default',
      [PermissionMode.Auto]: 'auto',
    },
    setup: ({
      folder,
      additionalFolders = [],
      hasMemory,
      mcpServers = [],
    }: OpenRuntimeSessionOptions) => ({
      mcpServers: [
        ...agentToolsServers({ memoryOf: hasMemory ? folder : undefined }),
        ...toAcpServers(mcpServers),
      ],
      _meta: {
        claudeCode: {
          options: {
            // Иначе в режиме «спрашивать» он просил бы одобрить каждую заметку.
            allowedTools: [`mcp__${AGENT_TOOLS_SERVER}__${UPDATE_MEMORY_TOOL}`],
            disallowedTools: SCHEDULING_TOOLS,
            settings: {
              disabledMcpjsonServers: findProjectMcpServers([
                folder,
                ...additionalFolders,
              ]),
              permissions: {
                // Из этих файлов Claude запускает hooks без вопроса. В режиме
                // «решает сам» он мог бы и создать их без пользователя.
                ask: [`Edit(/${folder}/.claude/settings*.json)`],
              },
            },
          },
        },
      },
    }),
  };
  protected override readonly environmentFor = () => ({
    // Иначе правила проекта из дополнительной папки Claude не прочитал бы.
    CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD: '1',
    // Своя память Claude лежит в `~/.claude`: её не видно в Web, а удаление агента
    // её не стирает.
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    // Запрет инструментов не убирает саму команду `/loop`.
    CLAUDE_CODE_DISABLE_CRON: '1',
  });

  constructor(executables: Executables, adapters: AdapterStore) {
    super(executables, adapters);
  }
}
