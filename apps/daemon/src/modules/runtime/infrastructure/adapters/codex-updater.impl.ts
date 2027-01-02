import { Injectable } from '@nestjs/common';

import {
  CODEX_UPDATE_COMMAND_SINCE,
  RuntimeKind,
} from '@murr/contracts/server/machines';

import { CliUpdater } from '../cli/cli-updater.js';
import { Executables } from '../cli/executables.js';

@Injectable()
export class CodexUpdater extends CliUpdater {
  public override readonly kind = RuntimeKind.Codex;
  protected override readonly command = 'codex';
  protected override readonly installer = {
    url: 'https://chatgpt.com/codex/install.sh',
    shell: 'sh',
    environment: { CODEX_NON_INTERACTIVE: 'true' },
  } as const;
  protected override readonly updateCommandSince = CODEX_UPDATE_COMMAND_SINCE;

  constructor(executables: Executables) {
    super(executables);
  }
}
