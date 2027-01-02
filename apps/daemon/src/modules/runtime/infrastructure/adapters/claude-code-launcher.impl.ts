import { Injectable } from '@nestjs/common';

import { PermissionMode } from '@murr/contracts/server/agents';
import { RuntimeKind } from '@murr/contracts/server/machines';

import { AcpLauncher } from '../acp/acp-launcher.js';
import { AdapterStore } from '../acp/adapter-store.js';
import { CLAUDE_CODE_ADAPTER } from '../acp/adapters.js';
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
    setup: {
      _meta: {
        claudeCode: { options: { disallowedTools: SCHEDULING_TOOLS } },
      },
    },
  };
  protected override readonly environment = {
    // Иначе правила проекта из дополнительной папки Claude не прочитал бы.
    CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD: '1',
    // Запрет инструментов не убирает саму команду `/loop`.
    CLAUDE_CODE_DISABLE_CRON: '1',
  };

  constructor(executables: Executables, adapters: AdapterStore) {
    super(executables, adapters);
  }
}
