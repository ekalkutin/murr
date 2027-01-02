import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { CliDetector } from '../cli/cli-detector.js';
import type { Executable } from '../cli/executable.js';
import { Executables } from '../cli/executables.js';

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
  /** Требование `@agentclientprotocol/claude-agent-acp` 0.120.1. */
  protected override readonly minimumVersion = '2.1.327';

  constructor(executables: Executables) {
    super(executables);
  }

  protected override async hasSubscription(cli: Executable): Promise<boolean> {
    const { stdout } = await cli.run('auth', 'status', '--json');
    const { loggedIn, authMethod } = authStatusSchema.parse(JSON.parse(stdout));

    return loggedIn && SUBSCRIPTION_METHODS.includes(authMethod);
  }
}
