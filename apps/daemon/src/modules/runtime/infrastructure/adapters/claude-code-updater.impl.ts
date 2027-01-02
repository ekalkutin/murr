import { Injectable } from '@nestjs/common';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { CliUpdater } from '../cli/cli-updater.js';
import { Executables } from '../cli/executables.js';

@Injectable()
export class ClaudeCodeUpdater extends CliUpdater {
  public override readonly kind = RuntimeKind.ClaudeCode;
  protected override readonly command = 'claude';
  protected override readonly installer = {
    url: 'https://claude.ai/install.sh',
    shell: 'bash',
  } as const;

  constructor(executables: Executables) {
    super(executables);
  }
}
