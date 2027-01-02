import { afterEach, expect, it, vi } from 'vitest';

import type { PairMachineUseCase } from '../../modules/machine/index.js';

import { PairCommand } from './pair.command.js';

const execute = vi.fn<PairMachineUseCase['execute']>();
const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);

afterEach(() => void write.mockClear());

const run = async (isCodeAccepted: boolean): Promise<string> => {
  const machine = { name: 'home-pc', serverUrl: 'https://murr.test' };
  execute.mockResolvedValue({ machine, isCodeAccepted } as Awaited<
    ReturnType<PairMachineUseCase['execute']>
  >);
  const command = new PairCommand({ execute } as unknown as PairMachineUseCase);
  await command.run(['ABCD-2345'], { replace: false });
  return String(write.mock.lastCall![0]);
};

it('names the server the machine was paired with', async () => {
  expect(await run(true)).toMatch(
    /^Paired as "home-pc" with https:\/\/murr\.test\./,
  );
});

it('does not say "Paired" when the code was not accepted', async () => {
  const text = await run(false);

  expect(text).not.toContain('Paired');
  expect(text).toContain('still "home-pc" at https://murr.test');
  expect(text).toContain('--replace');
});
