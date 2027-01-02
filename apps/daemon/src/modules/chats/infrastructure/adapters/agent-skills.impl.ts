import { Injectable, Logger } from '@nestjs/common';

import {
  ChatsErrorCode,
  type InstallSkillDto,
  type LoadSkillFileDto,
  type RemoveSkillDto,
  type SkillSourceDto,
} from '@murr/contracts/daemon/chats';

import { AgentFolders, KnownAgents } from '../../../agents/index.js';
import {
  GitHubSkills,
  SkillException,
  SkillsFolder,
} from '../../../skills/index.js';
import { AgentFilesRejected } from '../../application/exceptions/index.js';
import { AgentSkills } from '../../application/ports/index.js';

@Injectable()
export class AgentSkillsImpl extends AgentSkills {
  private readonly logger = new Logger('Chats');
  /** Две установки сразу мешали бы друг другу. */
  private changes: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly agents: KnownAgents,
    private readonly folders: AgentFolders,
    private readonly github: GitHubSkills,
  ) {
    super();
  }

  public override list(agentId: string) {
    return this.explain(async () => (await this.folderOf(agentId)).list());
  }

  public override find(link: string) {
    return this.explain(() => this.github.find(link));
  }

  public override preview(source: SkillSourceDto) {
    return this.explain(() => this.github.preview(source));
  }

  public override readFile(request: LoadSkillFileDto) {
    return this.explain(() => this.github.readFile(request));
  }

  public override install({ agentId, source }: InstallSkillDto) {
    return this.explain(async () => {
      const skill = await this.github.load(source);
      return this.change(agentId, (folder) => folder.install(skill));
    });
  }

  public override remove({ agentId, name }: RemoveSkillDto) {
    return this.explain(() =>
      this.change(agentId, (folder) => folder.remove(name)),
    );
  }

  private change<Result>(
    agentId: string,
    action: (folder: SkillsFolder) => Promise<Result>,
  ): Promise<Result> {
    const change = this.changes.then(async () =>
      action(await this.folderOf(agentId)),
    );
    this.changes = change.catch(() => {});
    return change;
  }

  private async folderOf(agentId: string): Promise<SkillsFolder> {
    // Папку удалённого агента создавать заново нельзя.
    if (!this.agents.find(agentId))
      throw new AgentFilesRejected(ChatsErrorCode.AgentNotFound);
    return new SkillsFolder(await this.folders.provide(agentId));
  }

  private async explain<Result>(
    action: () => Promise<Result>,
  ): Promise<Result> {
    try {
      return await action();
    } catch (error) {
      if (!(error instanceof SkillException)) throw error;
      if (error.cause) this.logger.warn(`${error.message}. ${error.cause}`);
      throw new AgentFilesRejected(error.code);
    }
  }
}
