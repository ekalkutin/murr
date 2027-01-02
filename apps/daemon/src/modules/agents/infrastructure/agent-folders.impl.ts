import { mkdir, realpath, rename, rm } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';

import { Logger } from '@nestjs/common';
import { z } from 'zod';

import { AgentFolders } from '../application/agent-folders.js';
import type { KnownAgents } from '../application/known-agents.js';

export class AgentFoldersImpl extends AgentFolders {
  private readonly logger = new Logger('Agents');

  constructor(
    private readonly root: string,
    private readonly agents: KnownAgents,
  ) {
    super();
  }

  public override async provide(agentId: string): Promise<string> {
    const folder = this.pathOf(agentId);
    await mkdir(folder, { recursive: true });
    return folder;
  }

  public override async delete(agentId: string): Promise<void> {
    const folder = this.pathOf(agentId);
    const project = await this.findProjectIn(folder);
    if (project) {
      this.logger.warn(
        `Keeping ${folder} of a deleted agent: the project folder ${project} is or may be inside`,
      );
      return;
    }

    // Переименование не останавливается на полпути, а удаление может.
    const deleted = join(this.root, `.deleted-${agentId}`);
    await rm(deleted, { recursive: true, force: true });
    try {
      await rename(folder, deleted);
    } catch (error) {
      if (isMissing(error)) return;
      throw error;
    }
    await rm(deleted, { recursive: true, force: true });
  }

  /** Id приходит с сервера и не должен увести в чужую папку. */
  private pathOf(agentId: string): string {
    return join(this.root, z.uuid().parse(agentId));
  }

  /** Возвращает и папку, про которую нельзя узнать, где она на самом деле. */
  private async findProjectIn(folder: string): Promise<string | null> {
    const roots = await pathsOf(folder);
    for (const project of this.agents.projectFolders) {
      const paths = await pathsOf(project);
      const isInside =
        !roots ||
        !paths ||
        paths.some((path) => roots.some((root) => contains(root, path)));
      if (isInside) return project;
    }
    return null;
  }
}

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/**
 * Путь как его задали и настоящий: по дороге могут быть ссылки. `null`, если
 * настоящий узнать не удалось.
 */
const pathsOf = async (path: string): Promise<string[] | null> => {
  try {
    return [path, await realpath(path)];
  } catch (error) {
    return isMissing(error) ? [path] : null;
  }
};

const contains = (folder: string, path: string): boolean => {
  const way = relative(folder, path);
  return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way);
};
