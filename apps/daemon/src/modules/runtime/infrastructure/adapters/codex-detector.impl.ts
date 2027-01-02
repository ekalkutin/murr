import { Injectable } from '@nestjs/common';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { CliDetector } from '../cli/cli-detector.js';
import type { Executable } from '../cli/executable.js';
import { Executables } from '../cli/executables.js';

const SUBSCRIPTION = 'Logged in using ChatGPT';
const ANY_ANSWER = /logged in/i;

@Injectable()
export class CodexDetector extends CliDetector {
  public override readonly kind = RuntimeKind.Codex;
  protected override readonly command = 'codex';
  /** Требование `@agentclientprotocol/codex-acp` 2.18.0. */
  protected override readonly minimumVersion = '0.166.0';

  constructor(executables: Executables) {
    super(executables);
  }

  protected override async hasSubscription(cli: Executable): Promise<boolean> {
    // Codex отвечает в stderr.
    const { stdout, stderr } = await cli.run('login', 'status');
    const answer = `${stdout}${stderr}`;
    if (!ANY_ANSWER.test(answer)) throw new Error(answer.trim());

    return answer.includes(SUBSCRIPTION);
  }
}
