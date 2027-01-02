import { Command, CommandRunner } from 'nest-commander';

import {
  ASK_USER_COMMAND,
  serveAskUserTool,
} from '../../modules/runtime/index.js';

/** Запускает Codex, а не пользователь: stdout занят протоколом MCP. */
@Command({
  name: ASK_USER_COMMAND,
  description: 'serve the tool that Codex asks the user with',
  options: { hidden: true },
})
export class AskUserToolCommand extends CommandRunner {
  public override async run(): Promise<void> {
    await serveAskUserTool();
  }
}
