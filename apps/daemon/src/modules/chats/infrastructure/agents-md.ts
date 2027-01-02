import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  openSync,
  readSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

const NAMES = ['AGENTS.override.md', 'AGENTS.md'];
/** Столько же читает сам Codex. */
const MAX_BYTES = 32 * 1024;

/** Ищем там же, где Codex: от корня репозитория до самой папки. */
export const readAgentsMd = (folder: string): string =>
  pathFromRoot(folder).map(readFirst).filter(Boolean).join('\n\n');

const pathFromRoot = (folder: string): string[] => {
  const path = [folder];
  let root = folder;
  while (!existsSync(join(root, '.git'))) {
    const parent = dirname(root);
    if (parent === root) return [folder];
    path.unshift(parent);
    root = parent;
  }
  return path;
};

const readFirst = (folder: string): string => {
  for (const name of NAMES) {
    const text = readStart(join(folder, name));
    if (text) return text;
  }
  return '';
};

const readStart = (path: string): string => {
  let file: number;
  try {
    // Иначе канал вместо файла остановил бы весь daemon.
    file = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  } catch {
    return '';
  }
  try {
    if (!fstatSync(file).isFile()) return '';
    const content = Buffer.alloc(MAX_BYTES);
    const length = readSync(file, content);
    return content.toString('utf8', 0, length).trim();
  } finally {
    closeSync(file);
  }
};
