import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { CLAUDE_CODE_ADAPTER } from '../acp/adapters.js';
import { CliDetector } from '../cli/cli-detector.js';
import type { Executable } from '../cli/executable.js';
import { Executables } from '../cli/executables.js';
import { LatestVersions } from '../cli/latest-versions.js';

const SUBSCRIPTION_METHODS = [
  'claude.ai',
  // Токен из `claude setup-token`, тоже от подписки.
  'oauth_token',
];

const authStatusSchema = z.object({
  loggedIn: z.boolean(),
  authMethod: z.string(),
});

@Injectable()
export class ClaudeCodeDetector extends CliDetector {
  public override readonly kind = RuntimeKind.ClaudeCode;
  protected override readonly command = 'claude';
  protected override readonly packageName = '@anthropic-ai/claude-code';
  protected override readonly minimumVersion =
    CLAUDE_CODE_ADAPTER.minimumCliVersion;

  constructor(executables: Executables, latestVersions: LatestVersions) {
    super(executables, latestVersions);
  }

  protected override async hasSubscription(cli: Executable): Promise<boolean> {
    const { stdout } = await cli.run('auth', 'status', '--json');
    const { loggedIn, authMethod } = parseAuthStatus(stdout);

    return loggedIn && SUBSCRIPTION_METHODS.includes(authMethod);
  }
}

/** В ошибке JSON.parse() есть кусок ответа, поэтому пишем свою. */
const parseAuthStatus = (answer: string): z.infer<typeof authStatusSchema> => {
  try {
    return authStatusSchema.parse(JSON.parse(answer));
  } catch {
    throw new Error('Claude Code did not tell its sign-in status as expected');
  }
};
