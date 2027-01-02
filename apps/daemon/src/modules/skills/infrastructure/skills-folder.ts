import { hash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import {
  ChatsErrorCode,
  installedSkillSchema,
  SkillLimits,
  type InstalledSkillDto,
} from '@murr/contracts/daemon/chats';

import type { SkillPackage } from '../domain/skill-package.js';
import { SkillException } from '../domain/skill.exception.js';

/** Claude Code читает первую, Codex — вторую. */
const FOLDERS = [
  ['.claude', 'skills'],
  ['.agents', 'skills'],
] as const;
/** Отличает наши skills от тех, что агент завёл себе сам. */
const MARK_FILE = '.murr-skill.json';
/** Skill появляется и пропадает целиком: собираем и разбираем его здесь. */
const WORKSHOP = '.murr';

/**
 * Skills в личной папке агента. Список хранится в самих skills: прерванная
 * установка не оставит такого, который работает, но не виден.
 */
export class SkillsFolder {
  constructor(private readonly agentFolder: string) {}

  /** Только установленные через Murr, по имени. */
  public list(): InstalledSkillDto[] {
    const skills = new Map<string, InstalledSkillDto>();
    for (const folder of FOLDERS)
      for (const name of this.namesIn(folder)) {
        const skill = readMark(this.pathOf(folder, name));
        if (skill?.name === name) skills.set(name, skill);
      }
    return [...skills.values()].toSorted((a, b) => (a.name < b.name ? -1 : 1));
  }

  /** Меняется, когда skill добавили или удалили. */
  public version(): string {
    return hash('sha256', JSON.stringify(this.list()));
  }

  public async install(skill: SkillPackage): Promise<InstalledSkillDto> {
    const { name, description, allowedTools, hasHooks, source } = skill;
    const skills = this.list();
    const previous = skills.find((one) => one.name === name);
    const isSame = isDeepStrictEqual(previous?.source, source);
    if (previous && !isSame) throw nameTaken();
    if (!previous && skills.length >= SkillLimits.skillsPerAgentMaxCount)
      throw new SkillException(ChatsErrorCode.SkillsFull);

    const installed = previous ?? {
      name,
      description,
      allowedTools,
      hasHooks,
      source,
      installedAt: new Date().toISOString(),
    };
    // Прерванная установка могла успеть только в одну папку.
    const missing = FOLDERS.map((folder) => this.pathOf(folder, name)).filter(
      (path) => !readMark(path),
    );
    if (missing.some(exists)) throw nameTaken();

    await this.withWorkshop(async (workshop) => {
      const placed: string[] = [];
      try {
        for (const [index, path] of missing.entries()) {
          const draft = join(workshop, String(index));
          await writeSkill(draft, skill, installed);
          await mkdir(dirname(path), { recursive: true });
          await rename(draft, path);
          placed.push(path);
        }
      } catch (error) {
        for (const path of placed) await rename(path, join(workshop, 'undone'));
        throw error;
      }
    });
    return installed;
  }

  public async remove(name: string): Promise<void> {
    const copies = FOLDERS.filter((folder) =>
      this.namesIn(folder).includes(name),
    )
      .map((folder) => this.pathOf(folder, name))
      .filter(readMark);
    if (!copies.length) return;
    await this.withWorkshop(async (workshop) => {
      for (const [index, path] of copies.entries())
        await rename(path, join(workshop, String(index)));
    });
  }

  private async withWorkshop(
    work: (path: string) => Promise<void>,
  ): Promise<void> {
    const path = join(this.agentFolder, WORKSHOP);
    // Мог остаться от прерванной работы.
    await rm(path, { recursive: true, force: true });
    await mkdir(path);
    try {
      await work(path);
    } finally {
      await rm(path, { recursive: true, force: true });
    }
  }

  /** По ссылке вместо папки мы писали бы в чужое место, например в `~/.claude`. */
  private namesIn([parent, child]: (typeof FOLDERS)[number]): string[] {
    const path = join(this.agentFolder, parent);
    for (const folder of [path, join(path, child)]) {
      const stats = lstatSync(folder, { throwIfNoEntry: false });
      if (!stats) return [];
      if (!stats.isDirectory())
        throw new SkillException(ChatsErrorCode.SkillsUnreadable);
    }
    return readdirSync(join(path, child));
  }

  private pathOf(folder: (typeof FOLDERS)[number], name: string): string {
    return join(this.agentFolder, ...folder, name);
  }
}

const writeSkill = async (
  folder: string,
  { files }: SkillPackage,
  installed: InstalledSkillDto,
): Promise<void> => {
  await mkdir(folder);
  for (const { path, content, isExecutable } of files) {
    const target = join(folder, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, {
      flag: 'wx',
      mode: isExecutable ? 0o755 : 0o644,
    });
  }
  await writeFile(join(folder, MARK_FILE), JSON.stringify(installed, null, 2));
};

/** `null`, если это не наш skill. Папка принадлежит агенту, там бывает что угодно. */
const readMark = (folder: string): InstalledSkillDto | null => {
  const isPlain =
    lstatSync(folder, { throwIfNoEntry: false })?.isDirectory() &&
    lstatSync(join(folder, MARK_FILE), { throwIfNoEntry: false })?.isFile();
  if (!isPlain) return null;
  try {
    const mark = readFileSync(join(folder, MARK_FILE), 'utf8');
    return installedSkillSchema.parse(JSON.parse(mark));
  } catch {
    return null;
  }
};

const exists = (path: string): boolean =>
  !!lstatSync(path, { throwIfNoEntry: false });

const nameTaken = () => new SkillException(ChatsErrorCode.SkillNameTaken);
