import { Command, CommandRunner, Option } from 'nest-commander';

import { DEFAULT_SERVER_URL } from '@murr/contracts/server/address';
import { pairMachineSchema } from '@murr/contracts/server/machines';

import { PairMachineUseCase } from '../../modules/machine/index.js';

const { code: codeSchema, name: nameSchema } = pairMachineSchema.shape;

type PairOptions = Readonly<{
  name?: string;
  server?: string;
  replace: boolean;
}>;

@Command({
  name: 'pair',
  description: 'pair this machine with your account',
  arguments: '<code>',
  argsDescription: { code: 'pairing code, like ABCD-1234' },
})
export class PairCommand extends CommandRunner {
  constructor(private readonly pairMachine: PairMachineUseCase) {
    super();
  }

  public override async run(
    args: string[],
    options: PairOptions,
  ): Promise<void> {
    const { name = null, server = null, replace } = options;

    const { machine, isCodeAccepted } = await this.pairMachine.execute({
      code: this.parseCode(args),
      name,
      serverUrl: server,
      replace,
    });

    if (isCodeAccepted)
      process.stdout.write(
        `Paired as "${machine.name}" with ${machine.serverUrl}. Run "murr service install" to keep it online.\n`,
      );
    // Обычный вывод `pair` установщик не показывает.
    else
      process.stderr.write(
        `Nothing new was paired: the code is wrong, expired or already used. This machine is still "${machine.name}" at ${machine.serverUrl}, its chats are kept. To use another server, add --server <url>. To move to another account, add --replace, the chats here will be deleted.\n`,
      );
  }

  @Option({
    flags: '--name <name>',
    description:
      'machine name (default: the one it already has, or the name of the computer)',
  })
  public parseName(value: string): string {
    const name = nameSchema.safeParse(value);
    if (!name.success)
      this.command.error('The name must be 1 to 100 characters long.');

    return name.data;
  }

  @Option({
    flags: '--server <url>',
    description: `server address (default: the one this machine is paired with, or ${DEFAULT_SERVER_URL})`,
  })
  public parseServer(value: string): string {
    const url = URL.parse(value);
    if (url?.protocol !== 'https:' && url?.protocol !== 'http:')
      this.command.error(
        'The server address must start with https:// or http://.',
      );

    return url.origin;
  }

  @Option({
    flags: '--replace',
    description:
      'drop the previous pairing and delete its chats on this machine',
    defaultValue: false,
  })
  public parseReplace(): boolean {
    return true;
  }

  private parseCode([value, ...extraArgs]: string[]): string {
    if (extraArgs.length > 0)
      this.command.error(`Unexpected arguments: ${extraArgs.join(' ')}`);

    const code = codeSchema.safeParse(value);
    if (!code.success)
      this.command.error('The pairing code looks like ABCD-1234.');

    return code.data;
  }
}
