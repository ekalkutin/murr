import { Command, CommandRunner } from 'nest-commander';
import { z } from 'zod';

import { UdpPort } from '../../modules/links/index.js';

const ANY = 'any';
/** Ниже 1024 порты доступны только root. */
const portSchema = z.coerce.number().int().min(1024).max(65_535);

const guideTo = (port: number): string =>
  `Direct connections use UDP port ${port}. Allow incoming packets to it:
  ufw:     sudo ufw allow ${port}/udp
  cloud:   add a rule for UDP ${port} to the firewall in the panel of the provider
  Docker:  publish the port, -p ${port}:${port}/udp
`;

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
    if (value === ANY) this.udpPort.set(null);
    else if (value) await this.take(this.parse(value));
    const port = this.udpPort.get();
    process.stdout.write(
      port ? guideTo(port) : 'Direct connections use any free UDP port.\n',
    );
  }

  private async take(port: number): Promise<void> {
    const isFree = await this.udpPort.isFree(port);
    if (!isFree && port !== this.udpPort.get())
      this.command.error(
        `UDP port ${port} is busy: another program uses it. Choose another port, or free this one and repeat.`,
      );
    this.udpPort.set(port);
    if (!isFree)
      process.stdout.write(
        `UDP port ${port} is in use now, by a direct connection of Murr or by another program.\n`,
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
