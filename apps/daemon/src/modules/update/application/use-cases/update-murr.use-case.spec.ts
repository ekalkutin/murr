import { beforeEach, expect, it, vi } from 'vitest';

import { MurrBuiltFromSource } from '../exceptions/index.js';
import type { Installer, ReleaseSource } from '../ports/index.js';

import { UpdateMurrUseCase } from './update-murr.use-case.js';

const release = { version: '1.1.0', installer: '#!/bin/sh' };
const latest = vi.fn<ReleaseSource['latest']>();
const install = vi.fn<Installer['install']>();
const updateMurr = new UpdateMurrUseCase({ latest }, { install });

beforeEach(() => {
  vi.resetAllMocks();
  latest.mockResolvedValue(release);
});

it('installs a newer version', async () => {
  expect(await updateMurr.execute('1.0.0')).toBe(true);
  expect(install).toHaveBeenCalledExactlyOnceWith(release);
});

it('does nothing when the latest version is installed', async () => {
  expect(await updateMurr.execute('1.1.0')).toBe(false);
  expect(install).not.toHaveBeenCalled();
});

it('does not replace a build from source', async () => {
  await expect(updateMurr.execute('dev')).rejects.toThrow(MurrBuiltFromSource);
});
