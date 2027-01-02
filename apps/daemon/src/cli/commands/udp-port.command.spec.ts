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
  await new UdpPortCommand(new UdpPortImpl(directory)).run(args);
  return String(write.mock.lastCall![0]);
};

it('remembers the port until it is given up', async () => {
  expect(await run()).toContain('any free UDP port');
  expect(await run('41000')).toContain('UDP port 41000');
  expect(await run()).toContain('UDP port 41000');
  expect(await run('any')).toContain('any free UDP port');
});
