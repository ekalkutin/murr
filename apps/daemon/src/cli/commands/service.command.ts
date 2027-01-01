import { Command, CommandRunner, SubCommand } from 'nest-commander';

import {
  InstallServiceUseCase,
  UninstallServiceUseCase,
} from '../../modules/service/index.js';

@SubCommand({
  name: 'install',
  description: 'start the daemon now and with the system',
})
export class InstallServiceCommand extends CommandRunner {
  constructor(private readonly installService: InstallServiceUseCase) {
    super();
  }

  public override async run(): Promise<void> {
    await this.installService.execute();
    process.stdout.write('Murr is running and will start with the system.\n');
  }
}

@SubCommand({
  name: 'uninstall',
  description: 'stop the daemon and do not start it with the system',
})
export class UninstallServiceCommand extends CommandRunner {
  constructor(private readonly uninstallService: UninstallServiceUseCase) {
    super();
  }

  public override async run(): Promise<void> {
    await this.uninstallService.execute();
    process.stdout.write('Murr no longer starts with the system.\n');
  }
}

@Command({
  name: 'service',
  description: 'manage starting with the system',
  subCommands: [InstallServiceCommand, UninstallServiceCommand],
})
export class ServiceCommand extends CommandRunner {
  public override async run([unknownCommand]: string[]): Promise<void> {
    if (unknownCommand)
      this.command.error(`error: unknown command '${unknownCommand}'`);

    this.command.help();
  }
}
