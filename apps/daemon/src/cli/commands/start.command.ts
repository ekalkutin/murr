import { Command, CommandRunner } from 'nest-commander';

import { KeepMachineOnlineUseCase } from '../../modules/machine/index.js';

@Command({
  name: 'start',
  description: 'keep this machine online until stopped',
})
export class StartCommand extends CommandRunner {
  constructor(private readonly keepMachineOnline: KeepMachineOnlineUseCase) {
    super();
  }

  public override async run(): Promise<void> {
    const stop = new AbortController();
    process.once('SIGINT', () => stop.abort());
    process.once('SIGTERM', () => stop.abort());

    await this.keepMachineOnline.execute(stop.signal);
  }
}
