import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { UdpPortImpl } from '../../modules/links/infrastructure/adapters/udp-port.impl.js';

import { UdpPortCommand } from './udp-port.command.js';

let directory: string;
const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'murr-port-'));
});
afterEach(() => rmSync(directory, { recursive: true }));

const run = async (...args: string[]): Promise<string> => {
  const command = new UdpPortCommand(new UdpPortImpl(directory));
  command.setCommand({
    error: (message: string) => {
      throw new Error(message);
    },
  } as Parameters<typeof command.setCommand>[0]);
  await command.run(args);
  return write.mock.calls.splice(0).join('');
};
const occupy = async () => {
  const other = createSocket('udp4').bind(0);
  await once(other, 'listening');
  return other;
};

it('remembers the port until it is given up', async () => {
  expect(await run()).toContain('any free UDP port');
  expect(await run('41000')).toContain('UDP port 41000');
  expect(await run()).toContain('UDP port 41000');
  expect(await run('any')).toContain('any free UDP port');
});

it('starts with what has to be opened', async () => {
  const text = await run('41000');
  expect(text).toContain('sudo ufw allow 41000/udp');
  expect(text).toContain('-p 41000:41000/udp');
});

it('does not take a busy port', async () => {
  await run('41000');
  const other = await occupy();
  const { port } = other.address();

  await expect(run(String(port))).rejects.toThrow(`UDP port ${port} is busy`);
  expect(await run()).toContain('UDP port 41000');
  other.close();
});

it('may have taken the port itself', async () => {
  const other = await occupy();
  const { port } = other.address();
  new UdpPortImpl(directory).set(port);

  expect(await run(String(port))).toContain('a direct connection of Murr');
  other.close();
});
