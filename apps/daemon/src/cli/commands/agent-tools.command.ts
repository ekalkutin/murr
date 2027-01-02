import { Command, CommandRunner, Option } from 'nest-commander';

import {
  AGENT_TOOLS_COMMAND,
  ASK_USER_FLAG,
  MEMORY_OF_FLAG,
  serveAgentTools,
} from '../../modules/runtime/index.js';

type AgentToolsOptions = Readonly<{ askUser?: boolean; memoryOf?: string }>;

/** Запускает runtime, а не пользователь: stdout занят протоколом MCP. */
@Command({
  name: AGENT_TOOLS_COMMAND,
  description: 'serve the tools that Murr gives to an agent',
  options: { hidden: true },
})
export class AgentToolsCommand extends CommandRunner {
  public override async run(
    _: string[],
    { askUser, memoryOf }: AgentToolsOptions,
  ): Promise<void> {
    await serveAgentTools({ asksUser: askUser, memoryOf });
  }

  @Option({ flags: ASK_USER_FLAG, description: 'let the agent ask the user' })
  public parseAskUser(): boolean {
    return true;
  }

  @Option({
    flags: `${MEMORY_OF_FLAG} <folder>`,
    description: 'the folder of the agent whose memory to change',
  })
  public parseMemoryOf(value: string): string {
    return value;
  }
}
