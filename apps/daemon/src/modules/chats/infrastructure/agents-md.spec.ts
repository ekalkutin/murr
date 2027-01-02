import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { readAgentsMd } from './agents-md.js';

let root: string;
let folder: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'murr-agents-md-'));
  folder = join(root, 'team/agent');
  mkdirSync(folder, { recursive: true });
  mkdirSync(join(folder, '.git'));
});
afterEach(() => rmSync(root, { recursive: true }));

it('reads the files from the root of the repository to the folder', () => {
  writeFileSync(join(root, 'AGENTS.md'), 'root');
  writeFileSync(join(folder, 'AGENTS.md'), 'own\n');
  expect(readAgentsMd(folder)).toBe('own');

  rmSync(join(folder, '.git'), { recursive: true });
  mkdirSync(join(root, '.git'));
  expect(readAgentsMd(folder)).toBe('root\n\nown');
});

it('prefers the override, unless it is empty', () => {
  writeFileSync(join(folder, 'AGENTS.md'), 'usual');
  writeFileSync(join(folder, 'AGENTS.override.md'), ' \n');
  expect(readAgentsMd(folder)).toBe('usual');
  writeFileSync(join(folder, 'AGENTS.override.md'), 'special');
  expect(readAgentsMd(folder)).toBe('special');
});

it('reads only the start of a long file', () => {
  writeFileSync(join(folder, 'AGENTS.md'), 'a'.repeat(100_000));
  expect(readAgentsMd(folder)).toHaveLength(32 * 1024);
});

it('skips what is not a file', () => {
  expect(readAgentsMd(folder)).toBe('');
  execFileSync('mkfifo', [join(folder, 'AGENTS.override.md')]);
  mkdirSync(join(folder, 'AGENTS.md'));
  expect(readAgentsMd(folder)).toBe('');
});
