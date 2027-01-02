import type {
  FoundSkillDto,
  InstalledSkillDto,
  InstallSkillDto,
  LoadSkillFileDto,
  RemoveSkillDto,
  SkillPreviewDto,
  SkillSourceDto,
} from '@murr/contracts/daemon/chats';

/** Skills, которые агенту добавили в Murr. Отказывает исключением `AgentFilesRejected`. */
export abstract class AgentSkills {
  public abstract list(agentId: string): Promise<InstalledSkillDto[]>;
  /** Что есть по ссылке. Пустым список не бывает. */
  public abstract find(link: string): Promise<FoundSkillDto[]>;
  public abstract preview(source: SkillSourceDto): Promise<SkillPreviewDto>;
  /** `null`, если показать файл как текст нельзя. */
  public abstract readFile(request: LoadSkillFileDto): Promise<string | null>;
  public abstract install(request: InstallSkillDto): Promise<InstalledSkillDto>;
  public abstract remove(request: RemoveSkillDto): Promise<void>;
}
