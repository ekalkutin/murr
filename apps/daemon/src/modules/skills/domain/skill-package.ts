import { extname } from 'node:path/posix';

import {
  ChatsErrorCode,
  skillFilePathSchema,
  SkillLimits,
  type SkillFileDto,
  type SkillPreviewDto,
} from '@murr/contracts/daemon/chats';

import { SkillException } from './skill.exception.js';

export const SKILL_FILE = 'SKILL.md';

const SCRIPT_EXTENSIONS = new Set(
  '.sh .bash .zsh .fish .py .js .mjs .cjs .ts .mts .cts .rb .pl .php .lua .ps1 .bat .cmd .exe .applescript'.split(
    ' ',
  ),
);

/** Запись архива, ещё не проверенная. Путь отсчитывается от папки skill. */
export type PackedFile = Readonly<{
  path: string;
  sizeBytes: number;
  /** `false` для ссылки, устройства и всего остального. */
  isFile: boolean;
  isExecutable: boolean;
}>;

export type SkillFile = PackedFile & Readonly<{ content: Buffer }>;

/** Skill целиком, проверенный: его можно показать и установить. */
export type SkillPackage = Omit<SkillPreviewDto, 'files'> &
  Readonly<{ files: readonly SkillFile[] }>;

/** Отсюда CLI берут plugins и настройки. В skill такого не бывает. */
export const isHidden = (path: string): boolean =>
  path.split('/').some((part) => part.startsWith('.'));

/** Путь, который ведёт наружу, не пропускает, даже если он скрытый. */
export const withoutHidden = <File extends PackedFile>(
  files: readonly File[],
): File[] =>
  files.filter(
    ({ path }) =>
      !isHidden(path) || !skillFilePathSchema.safeParse(path).success,
  );

/** Бросает исключение, если такие файлы нельзя установить или показать честно. */
export const checkSkillFiles = (files: readonly PackedFile[]): void => {
  const isSafe = files.every(
    ({ path, isFile }) => isFile && skillFilePathSchema.safeParse(path).success,
  );
  if (!isSafe || hasClashes(files.map(({ path }) => path)))
    throw new SkillException(ChatsErrorCode.SkillUnsafe);

  const size = files.reduce((total, { sizeBytes }) => total + sizeBytes, 0);
  if (
    files.length > SkillLimits.filesMaxCount ||
    size > SkillLimits.filesMaxBytes
  )
    throw new SkillException(ChatsErrorCode.SkillTooLarge);
};

export const describeFile = ({
  path,
  sizeBytes,
  isExecutable,
  content,
}: SkillFile): SkillFileDto => ({
  path,
  sizeBytes,
  isScript:
    isExecutable ||
    SCRIPT_EXTENSIONS.has(extname(path).toLowerCase()) ||
    content.subarray(0, 2).toString('latin1') === '#!',
});

export const mainFileFirst = (
  a: Pick<PackedFile, 'path'>,
  b: Pick<PackedFile, 'path'>,
): number =>
  Number(b.path === SKILL_FILE) - Number(a.path === SKILL_FILE) ||
  (a.path < b.path ? -1 : 1);

/** macOS и Windows приняли бы такие файлы за один, и второй заменил бы первый. */
const hasClashes = (paths: readonly string[]): boolean => {
  const files = new Set(paths.map(toDiskName));
  return (
    files.size < paths.length ||
    [...files].some((path) => parentsOf(path).some((name) => files.has(name)))
  );
};

const toDiskName = (path: string): string =>
  path.normalize('NFC').toLowerCase();

const parentsOf = (path: string): string[] => {
  const parts = path.split('/');
  return parts.slice(1).map((_, index) => parts.slice(0, index + 1).join('/'));
};
