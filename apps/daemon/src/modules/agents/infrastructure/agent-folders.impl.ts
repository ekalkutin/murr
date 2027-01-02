import { mkdir, realpath, rename, rm } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';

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

  public override async delete(
    agentId: string,
    signal?: AbortSignal,
  ): Promise<void> {
    const folder = this.pathOf(agentId);
    const project = await this.findProjectIn(folder);
    if (project) {
      this.logger.warn(
        `Keeping ${folder} of a deleted agent: the project folder ${project} is inside`,
      );
      return;
    }

    // Переименование не останавливается на полпути, а удаление может.
    const deleted = join(this.root, `.deleted-${agentId}`);
    await rm(deleted, { recursive: true, force: true });
    signal?.throwIfAborted();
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

  /** Бросает ошибку, если проект может лежать внутри, но проверить это нельзя. */
  private async findProjectIn(folder: string): Promise<string | null> {
    const roots = await pathsOf(folder);
    const isInside = (path: string) =>
      roots.known.some((root) => contains(root, path));

    // Путь другой ОС здесь никуда не ведёт.
    for (const project of this.agents.projectFolders.filter(isAbsolute)) {
      const { known, reachable } = await pathsOf(project);
      if (known.some(isInside)) return project;
      if (reachable && isInside(reachable))
        throw new Error(
          `Murr cannot tell whether the project folder ${project} is inside ${folder}`,
        );
    }
    return null;
  }
}

type Paths = Readonly<{
  /** Путь как его задали и настоящий: по дороге могут быть ссылки. */
  known: string[];
  /** Настоящий путь до места, дальше которого пройти нельзя. */
  reachable?: string;
}>;

const codeOf = (error: unknown): unknown =>
  error instanceof Error && 'code' in error ? error.code : null;

const isMissing = (error: unknown): boolean => codeOf(error) === 'ENOENT';

/** Туда не пройти и агенту: он работает от того же пользователя. */
const BLOCKED_CODES: unknown[] = ['EACCES', 'ENOTDIR', 'ELOOP', 'ENAMETOOLONG'];

const pathsOf = async (path: string): Promise<Paths> => {
  try {
    return { known: [path, await realpath(path)] };
  } catch (error) {
    if (isMissing(error)) return { known: [path] };
    if (!BLOCKED_CODES.includes(codeOf(error))) throw error;

    const parent = await pathsOf(dirname(path));
    return {
      known: [path],
      reachable: parent.reachable ?? parent.known.at(-1),
    };
  }
};

const contains = (folder: string, path: string): boolean => {
  const way = relative(folder, path);
  return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way);
};
