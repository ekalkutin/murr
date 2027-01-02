import { Injectable } from '@nestjs/common';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { hideQuoted, outputForLog } from '../../../../shared/program-output.js';
import { CODEX_ADAPTER } from '../acp/adapters.js';
import { CliDetector } from '../cli/cli-detector.js';
import type { Executable } from '../cli/executable.js';
import { Executables } from '../cli/executables.js';
import { LatestVersions } from '../cli/latest-versions.js';

const SUBSCRIPTION = 'Logged in using ChatGPT';
const ANY_ANSWER = /logged in/i;

@Injectable()
export class CodexDetector extends CliDetector {
  public override readonly kind = RuntimeKind.Codex;
  protected override readonly command = 'codex';
  protected override readonly packageName = '@openai/codex';
  protected override readonly minimumVersion = CODEX_ADAPTER.minimumCliVersion;

  constructor(executables: Executables, latestVersions: LatestVersions) {
    super(executables, latestVersions);
  }

  protected override async hasSubscription(cli: Executable): Promise<boolean> {
    // Codex отвечает в stderr.
    const { stdout, stderr } = await cli.run('login', 'status');
    const answer = `${stdout}${stderr}`;
    if (!ANY_ANSWER.test(answer))
      throw new Error(outputForLog(hideQuoted(answer)));

    return answer.includes(SUBSCRIPTION);
  }
}
