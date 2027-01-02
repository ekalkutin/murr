import { Injectable } from '@nestjs/common';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { AcpLauncher } from '../acp/acp-launcher.js';
import { AdapterStore } from '../acp/adapter-store.js';
import { CLAUDE_CODE_ADAPTER } from '../acp/adapters.js';
import { Executables } from '../cli/executables.js';

@Injectable()
export class ClaudeCodeLauncher extends AcpLauncher {
  public override readonly kind = RuntimeKind.ClaudeCode;
  protected override readonly command = 'claude';
  protected override readonly adapter = CLAUDE_CODE_ADAPTER;
  protected override readonly cliPathVariable = 'CLAUDE_CODE_EXECUTABLE';

  constructor(executables: Executables, adapters: AdapterStore) {
    super(executables, adapters);
  }
}
