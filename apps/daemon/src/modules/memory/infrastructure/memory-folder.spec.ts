import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { MemoryLimits } from '@murr/contracts/daemon/chats';

import { editMemory } from '../domain/edit-memory.js';
import { MemoryProblem } from '../domain/memory.exception.js';

import { MemoryFolder } from './memory-folder.js';

let agentFolder: string;
let memory: MemoryFolder;
const inMemory = (name = '') => join(agentFolder, 'memory', name);

beforeEach(() => {
  agentFolder = mkdtempSync(join(tmpdir(), 'murr-agent-'));
  memory = new MemoryFolder(agentFolder);
});

afterEach(() => rmSync(agentFolder, { recursive: true, force: true }));

const write = (file: string, text: string) => memory.change(file, () => text);

it('has nothing and creates nothing until the first note', () => {
  expect(memory.list()).toEqual([]);
  expect(memory.read('MEMORY.md')).toBeNull();
  expect(memory.readMain()).toEqual({ text: '', topics: [] });
  expect(existsSync(inMemory())).toBe(false);
});

it('lists the main file first and skips what is not the memory', async () => {
  await write('build.md', 'b');
  await write('MEMORY.md', 'я');
  await write('a-topic.md', 'a');
  writeFileSync(inMemory('Draft.txt'), '');
  mkdirSync(inMemory('folder.md'));

  expect(memory.list()).toMatchObject([
    { file: 'MEMORY.md', sizeBytes: 2 },
    { file: 'a-topic.md', sizeBytes: 1 },
    { file: 'build.md', sizeBytes: 1 },
  ]);
  expect(memory.readMain()).toEqual({
    text: 'я',
    topics: ['a-topic.md', 'build.md'],
  });
});

it('removes a file together with its last text', async () => {
  await write('tea.md', 'Green');

  await expect(write('tea.md', '')).resolves.toBeNull();

  expect(memory.list()).toEqual([]);
});

it('keeps every note of chats that write at once', async () => {
  const notes = Array.from({ length: 40 }, (_, index) => `- Note ${index}`);
  await Promise.all(
    notes.map((newText) =>
      new MemoryFolder(agentFolder).change('MEMORY.md', (text) =>
        editMemory(text ?? '', { newText }),
      ),
    ),
  );

  const saved = memory.read('MEMORY.md')!.trim().split('\n');
  expect(saved.toSorted()).toEqual(notes.toSorted());
});

it.each([
  ['MEMORY.md', MemoryLimits.mainFileMaxBytes],
  ['tea.md', MemoryLimits.topicMaxBytes],
])('keeps %s within its limit in bytes', async (file, limit) => {
  const text = 'я'.repeat(limit / 2);
  await write(file, text);

  await expect(write(file, `${text}!`)).rejects.toMatchObject({
    problem: MemoryProblem.TooLarge,
  });
  expect(memory.read(file)).toBe(text);
});

it('lets a file that is too large be shortened step by step', async () => {
  mkdirSync(inMemory());
  writeFileSync(inMemory('MEMORY.md'), 'a'.repeat(20_000));

  await write('MEMORY.md', 'a'.repeat(15_000));

  expect(memory.read('MEMORY.md')).toHaveLength(15_000);
});

it('does not take one topic too many', async () => {
  for (let index = 0; index < MemoryLimits.topicsMaxCount; index++)
    await write(`topic-${index}.md`, 'a');

  await expect(write('one-more.md', 'a')).rejects.toMatchObject({
    problem: MemoryProblem.Full,
  });
  await write('topic-0.md', 'b');
  await write('MEMORY.md', 'c');
});

it('leaves the previous text when the new one cannot be written', async () => {
  await write('MEMORY.md', 'Likes tea');

  await expect(
    memory.change('MEMORY.md', () => {
      throw new Error('no');
    }),
  ).rejects.toThrow('no');

  await write('MEMORY.md', 'Likes coffee');
  expect(readdirSync(inMemory()).toSorted()).toEqual(['.lock', 'MEMORY.md']);
});

it.each(['MEMORY.md', '.lock', ''])(
  'does not follow a link in place of "%s"',
  async (name) => {
    const secret = join(agentFolder, 'secret');
    if (name) {
      mkdirSync(inMemory());
      writeFileSync(secret, 'key');
    } else {
      mkdirSync(secret);
      writeFileSync(join(secret, 'MEMORY.md'), 'key');
    }
    symlinkSync(secret, inMemory(name).replace(/\/$/, ''));

    const unreadable = { problem: MemoryProblem.Unreadable };
    await expect(write('MEMORY.md', 'new')).rejects.toMatchObject(unreadable);
    if (name !== '.lock')
      expect(() => memory.read('MEMORY.md')).toThrow('cannot be used');
    expect(
      readFileSync(name ? secret : join(secret, 'MEMORY.md'), 'utf8'),
    ).toBe('key');
  },
);

it('does not write through a link left in place of the temporary file', async () => {
  const secret = join(agentFolder, 'secret');
  writeFileSync(secret, 'key');
  mkdirSync(inMemory());
  symlinkSync(secret, inMemory('.MEMORY.md.tmp'));

  await write('MEMORY.md', 'new');

  expect(readFileSync(secret, 'utf8')).toBe('key');
  expect(memory.read('MEMORY.md')).toBe('new');
});

it('does not show a file that is not text', () => {
  mkdirSync(inMemory());
  writeFileSync(inMemory('MEMORY.md'), Buffer.from([0xff, 0xfe, 0x00]));

  expect(() => memory.read('MEMORY.md')).toThrow('cannot be used');
});

it('does not take a path for a name', async () => {
  expect(() => memory.read('../secret.md')).toThrow();
  await expect(write('../secret.md', 'a')).rejects.toThrow();
});
