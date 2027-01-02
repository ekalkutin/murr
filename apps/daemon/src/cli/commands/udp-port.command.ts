import { Command, CommandRunner } from 'nest-commander';
import { z } from 'zod';

import { UdpPort } from '../../modules/links/index.js';

const ANY = 'any';
/** Ниже 1024 порты доступны только root. */
const portSchema = z.coerce.number().int().min(1024).max(65_535);

@Command({
  name: 'udp-port',
  description:
    'use one UDP port for direct connections, to open it in the firewall of a server',
  arguments: '[port]',
  argsDescription: { port: `a port from 1024 to 65535, or "${ANY}"` },
})
export class UdpPortCommand extends CommandRunner {
  constructor(private readonly udpPort: UdpPort) {
    super();
  }

  public override async run([value]: string[]): Promise<void> {
    if (value) this.udpPort.set(value === ANY ? null : this.parse(value));
    const port = this.udpPort.get();
    process.stdout.write(
      port
        ? `Direct connections use UDP port ${port}. Incoming packets to it must be allowed in the firewall.\n`
        : 'Direct connections use any free UDP port.\n',
    );
  }

  private parse(value: string): number {
    const port = portSchema.safeParse(value);
    return (
      port.data ??
      this.command.error(`The port must be 1024 to 65535, or "${ANY}".`)
    );
  }
}
