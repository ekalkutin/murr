import { Injectable } from '@nestjs/common';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { AcpLauncher } from '../acp/acp-launcher.js';
import { Executables } from '../cli/executables.js';

@Injectable()
export class CodexLauncher extends AcpLauncher {
  public override readonly kind = RuntimeKind.Codex;
  protected override readonly command = 'codex';
  protected override readonly adapterPackage = '@agentclientprotocol/codex-acp';
  protected override readonly cliPathVariable = 'CODEX_PATH';

  constructor(executables: Executables) {
    super(executables);
  }
}
