import { Injectable } from '@nestjs/common';

import { PermissionMode } from '@murr/contracts/server/agents';
import { RuntimeKind } from '@murr/contracts/server/machines';

import type { OpenRuntimeSessionOptions } from '../../application/ports/index.js';
import { AcpLauncher } from '../acp/acp-launcher.js';
import { AdapterStore } from '../acp/adapter-store.js';
import { CODEX_ADAPTER } from '../acp/adapters.js';
import { toAcpServers } from '../acp/to-acp-servers.js';
import {
  AGENT_TOOLS_SERVER,
  agentToolsServers,
} from '../agent-tools/agent-tools.js';
import { Executables } from '../cli/executables.js';

/** Сколько бы пользователь ни думал над ответом, вызов не должен оборваться. */
const ANSWER_TIMEOUT_SECONDS = 30 * 24 * 60 * 60;

const MCP_SERVER_CONFIG = {
  // Иначе инструмент, который назвал себя безопасным, Codex вызвал бы без вопроса.
  default_tools_approval_mode: 'prompt',
  // По умолчанию — минута и десять секунд: мало для долгой работы и для `npx`,
  // который сначала скачивает сервер.
  tool_timeout_sec: 60 * 60,
  startup_timeout_sec: 60,
};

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
    setup: ({
      folder,
      hasMemory,
      mcpServers = [],
    }: OpenRuntimeSessionOptions) => ({
      mcpServers: [
        ...agentToolsServers({
          asksUser: true,
          memoryOf: hasMemory ? folder : undefined,
        }),
        ...toAcpServers(mcpServers),
      ],
    }),
  };
  protected override readonly environmentFor = ({
    folder,
    mcpServers = [],
  }: OpenRuntimeSessionOptions) => ({
    CODEX_CONFIG: JSON.stringify({
      // Иначе `.codex` в папке, который мог создать и сам агент, запускал бы
      // программы и разрешал команды без вопроса.
      projects: { [folder]: { trust_level: 'untrusted' } },
      // Своя память Codex общая для всех агентов, а у каждого агента она отдельная.
      features: { memories: false },
      // Без этого Codex из терминала запомнил бы и чаты агентов.
      memories: { use_memories: false, generate_memories: false },
      mcp_servers: {
        [AGENT_TOOLS_SERVER]: {
          tool_timeout_sec: ANSWER_TIMEOUT_SECONDS,
          default_tools_approval_mode: 'approve',
        },
        ...Object.fromEntries(
          mcpServers.map(({ name }) => [name, MCP_SERVER_CONFIG]),
        ),
      },
    }),
  });

  constructor(executables: Executables, adapters: AdapterStore) {
    super(executables, adapters);
  }
}
