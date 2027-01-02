import { afterEach, expect, it, vi } from 'vitest';

import type { PairMachineUseCase } from '../../modules/machine/index.js';

import { PairCommand } from './pair.command.js';

const execute = vi.fn<PairMachineUseCase['execute']>();
const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

afterEach(() => void vi.clearAllMocks());

const run = async (isCodeAccepted: boolean): Promise<void> => {
  const machine = { name: 'home-pc', serverUrl: 'https://murr.test' };
  execute.mockResolvedValue({ machine, isCodeAccepted } as Awaited<
    ReturnType<PairMachineUseCase['execute']>
  >);
  const command = new PairCommand({ execute } as unknown as PairMachineUseCase);
  await command.run(['ABCD-2345'], { replace: false });
};

it('names the server the machine was paired with', async () => {
  await run(true);

  expect(stdout.mock.lastCall![0]).toMatch(
    /^Paired as "home-pc" with https:\/\/murr\.test\./,
  );
});

it('says where the installer does not hide it that the code was not accepted', async () => {
  await run(false);

  expect(stdout).not.toHaveBeenCalled();
  const text = stderr.mock.lastCall![0];
  expect(text).not.toContain('Paired');
  expect(text).toContain('still "home-pc" at https://murr.test');
  expect(text).toContain('--replace');
});
