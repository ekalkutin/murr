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
        `Keeping ${folder} of a deleted agent: ${project.name} works in ${project.folder}`,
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

  private async findProjectIn(
    folder: string,
  ): Promise<{ name: string; folder: string } | null> {
    const real = await realPath(folder);
    for (const { name, folders } of this.agents.all)
      for (const project of folders) {
        const path = relative(real, await realPath(project));
        const isOutside =
          path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path);
        if (!isOutside) return { name, folder: project };
      }
    return null;
  }
}

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/** Дополнительная папка может быть ссылкой внутрь личной. */
const realPath = (path: string): Promise<string> =>
  realpath(path).catch(() => path);
