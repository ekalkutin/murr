import { posix } from 'node:path';

import {
  ChatsErrorCode,
  SkillLimits,
  type FoundSkillDto,
  type LoadSkillFileDto,
  type SkillPreviewDto,
  type SkillSourceDto,
} from '@murr/contracts/daemon/chats';

import { parseSkillLink, resolveSkillLink } from '../domain/skill-link.js';
import { readSkillManifest } from '../domain/skill-manifest.js';
import {
  checkSkillFiles,
  describeFile,
  isHidden,
  mainFileFirst,
  SKILL_FILE,
  withoutHidden,
  type PackedFile,
  type SkillFile,
  type SkillPackage,
} from '../domain/skill-package.js';
import { SkillException } from '../domain/skill.exception.js';

import type { GitHub } from './github.js';
import { readArchive } from './read-archive.js';

/** Столько пользователь выбирает skill и смотрит его файлы. */
const ARCHIVE_LIFETIME_MS = 10 * 60_000;

type Download = Readonly<{
  key: string;
  archive: Promise<Buffer>;
  expiry: NodeJS.Timeout;
}>;

/** Skills в открытых репозиториях GitHub. Ничего из них не запускает. */
export class GitHubSkills {
  /** Только последний архив: он занимает до ста мегабайт. */
  private latest: Download | null = null;

  constructor(private readonly github: GitHub) {}

  public async find(text: string): Promise<FoundSkillDto[]> {
    const link = parseSkillLink(text);
    const source = resolveSkillLink(link, await this.github.refsOf(link));
    const entries = await readArchive(
      await this.download(source),
      (file) => isSkillFile(file) && isInside(source.path, file.path),
    );

    const skills = entries
      .filter(({ content }) => content)
      .map(({ path, content }) => ({ path: folderOf(path), content }))
      .filter(({ path }, _, all) => !all.some((one) => isInner(path, one.path)))
      .toSorted((a, b) => (a.path < b.path ? -1 : 1))
      .flatMap(({ path, content }) => {
        const manifest = manifestOf({ ...source, path }, content!);
        if (!manifest) return [];
        const { name, description } = manifest;
        return { name, description, source: { ...source, path } };
      })
      .slice(0, SkillLimits.skillsPerLinkMaxCount);
    if (!skills.length) throw notFound();
    return skills;
  }

  public async preview(source: SkillSourceDto): Promise<SkillPreviewDto> {
    const skill = await this.load(source);
    return { ...skill, files: skill.files.map(describeFile) };
  }

  /** `null`, если это не текст или файл слишком большой. */
  public async readFile({
    source,
    file,
  }: LoadSkillFileDto): Promise<string | null> {
    const { files } = await this.load(source);
    const found = files.find(({ path }) => path === file);
    if (!found) throw notFound();
    return found.sizeBytes > SkillLimits.shownFileMaxBytes
      ? null
      : toText(found.content);
  }

  public async load(source: SkillSourceDto): Promise<SkillPackage> {
    const isOwn = ({ path }: PackedFile) => isInside(source.path, path);
    let loadedBytes = 0;
    const entries = await readArchive(
      await this.download(source),
      (file) =>
        isOwn(file) &&
        !isHidden(pathInside(source.path, file.path)) &&
        (loadedBytes += file.sizeBytes) <= SkillLimits.filesMaxBytes,
    );

    const files = withoutHidden(
      entries
        .filter(isOwn)
        .map((file) => ({ ...file, path: pathInside(source.path, file.path) })),
    ).toSorted(mainFileFirst);
    checkSkillFiles(files);

    const main = files.find((file) => isSkillFile(file) && file.content);
    const manifest =
      main?.path === SKILL_FILE && manifestOf(source, main.content!);
    if (!manifest) throw notFound();
    return {
      ...manifest,
      source,
      instructions: toText(main.content!)!,
      files: files as SkillFile[],
    };
  }

  private async download(source: SkillSourceDto): Promise<Buffer> {
    const key = `${source.owner}/${source.repo}/${source.commit}`;
    if (this.latest?.key !== key) this.forget();

    const download = (this.latest ??= {
      key,
      archive: this.github.archiveOf(source),
      expiry: setTimeout(() => this.forget(), ARCHIVE_LIFETIME_MS).unref(),
    });
    try {
      return await download.archive;
    } catch (error) {
      if (this.latest === download) this.forget();
      throw error;
    }
  }

  private forget(): void {
    clearTimeout(this.latest?.expiry);
    this.latest = null;
  }
}

const isSkillFile = ({ path, sizeBytes }: PackedFile): boolean =>
  posix.basename(path) === SKILL_FILE &&
  sizeBytes <= SkillLimits.instructionsMaxBytes;

const folderOf = (path: string): string =>
  path.split('/').slice(0, -1).join('/');

const isInside = (folder: string, path: string): boolean =>
  !folder || path.startsWith(`${folder}/`);

/** Skill внутри другого skill — часть его файлов. */
const isInner = (folder: string, other: string): boolean =>
  folder !== other && isInside(other, folder);

const pathInside = (folder: string, path: string): string =>
  folder ? path.slice(folder.length + 1) : path;

const manifestOf = ({ path, repo }: SkillSourceDto, content: Buffer) => {
  const text = toText(content);
  return text === null
    ? null
    : readSkillManifest(text, path.split('/').at(-1) || repo);
};

const toText = (content: Buffer): string | null => {
  if (content.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      content,
    );
  } catch {
    return null;
  }
};

const notFound = () => new SkillException(ChatsErrorCode.SkillNotFound);
