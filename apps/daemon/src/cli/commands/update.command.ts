import { Command, CommandRunner } from 'nest-commander';

import { UpdateMurrUseCase } from '../../modules/update/index.js';
import { MURR_VERSION } from '../../shared/murr-version.js';

@Command({ name: 'update', description: 'install the latest version of Murr' })
export class UpdateCommand extends CommandRunner {
  constructor(private readonly updateMurr: UpdateMurrUseCase) {
    super();
  }

  public override async run(): Promise<void> {
    const isUpdated = await this.updateMurr.execute();
    if (!isUpdated)
      process.stdout.write(`Murr ${MURR_VERSION} is the latest version.\n`);
  }
}
