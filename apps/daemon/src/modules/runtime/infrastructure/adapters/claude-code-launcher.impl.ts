import { Injectable } from '@nestjs/common';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { AcpLauncher } from '../acp/acp-launcher.js';
import { Executables } from '../cli/executables.js';

@Injectable()
export class ClaudeCodeLauncher extends AcpLauncher {
  public override readonly kind = RuntimeKind.ClaudeCode;
  protected override readonly command = 'claude';
  protected override readonly adapterPackage =
    '@agentclientprotocol/claude-agent-acp';
  protected override readonly cliPathVariable = 'CLAUDE_CODE_EXECUTABLE';

  constructor(executables: Executables) {
    super(executables);
  }
}
