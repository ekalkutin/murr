import {
  ChatsErrorCode,
  SkillLimits,
  type FoundSkillDto,
  type InstalledSkillDto,
  type InstallSkillDto,
  type LoadSkillFileDto,
  type RemoveSkillDto,
  type SkillPreviewDto,
  type SkillSourceDto,
} from '@murr/contracts/daemon/chats';

import { SKILL_INSTRUCTIONS_FILE } from '../lib/skill-files';
import { isSameSource } from '../lib/skill-source';

const COMMIT = '3f1c9a7be20d4586a1f0c2d9e8b7a6543210fedc';

type PreparedFile = { text: string | null; isScript?: boolean };
type PreparedSkill = Omit<SkillPreviewDto, 'files' | 'instructions'> & {
  files: Record<string, PreparedFile>;
};

const sourceOf = (path: string): SkillSourceDto => ({
  owner: 'murr-examples',
  repo: 'skills',
  commit: COMMIT,
  path,
});

const instructionsOf = (
  name: string,
  description: string,
  body: string,
  more = '',
): string =>
  `---\nname: ${name}\ndescription: ${description}\n${more}---\n\n${body}\n`;

const simpleSkill = (
  name: string,
  description: string,
  body: string,
): PreparedSkill => ({
  name,
  description,
  source: sourceOf(`skills/${name}`),
  allowedTools: [],
  hasHooks: false,
  files: {
    [SKILL_INSTRUCTIONS_FILE]: {
      text: instructionsOf(name, description, body),
    },
  },
});

const RELEASE_DESCRIPTION =
  'Готовит выпуск: список изменений, номер версии и тег. Нужен, когда просят выпустить новую версию.';

const RELEASE: PreparedSkill = {
  name: 'release-helper',
  description: RELEASE_DESCRIPTION,
  source: sourceOf('skills/release-helper'),
  allowedTools: ['Bash(git:*)', 'Bash(./scripts/release.sh:*)', 'Read'],
  hasHooks: true,
  files: {
    [SKILL_INSTRUCTIONS_FILE]: {
      text: instructionsOf(
        'release-helper',
        RELEASE_DESCRIPTION,
        '# Выпуск версии\n\n1. Собери изменения с прошлого тега.\n2. Запусти `scripts/release.sh`.\n3. Покажи список изменений.\n\n<!-- Этот комментарий в Markdown не видно. -->',
        'allowed-tools: Bash(git:*) Bash(./scripts/release.sh:*) Read\nhooks:\n  PostToolUse:\n    - hooks:\n        - type: command\n          command: ./scripts/check.sh\n',
      ),
    },
    'assets/logo.png': { text: null },
    'references/versioning.md': {
      text: '# Номера версий\n\nСледуем semver.\n',
    },
    'scripts/check.sh': {
      text: '#!/bin/sh\ngit diff --check\n',
      isScript: true,
    },
    'scripts/release.sh': {
      text: '#!/bin/sh\nset -e\ngit tag "$1"\ngit push origin "$1"\n',
      isScript: true,
    },
  },
};

const PREPARED = [
  simpleSkill(
    'code-review',
    'Просматривает изменения и находит ошибки до слияния.',
    '# Проверка кода\n\nСначала прочитай весь diff, потом пиши замечания.',
  ),
  RELEASE,
  simpleSkill(
    'sql-migrations',
    'Пишет миграции, которые можно выполнить без остановки сервиса.',
    '# Миграции\n\nНовый столбец сначала добавляй пустым.',
  ),
];

/** A part of the link chooses the refusal. */
const REFUSALS: Record<string, ChatsErrorCode> = {
  private: ChatsErrorCode.SkillSourceNotFound,
  unavailable: ChatsErrorCode.SkillSourceUnavailable,
  huge: ChatsErrorCode.SkillSourceTooLarge,
  empty: ChatsErrorCode.SkillNotFound,
  unsafe: ChatsErrorCode.SkillUnsafe,
};

const summaryOf = ({
  name,
  description,
  source,
}: PreparedSkill): FoundSkillDto => ({ name, description, source });

const preparedAt = ({ path }: SkillSourceDto): PreparedSkill | undefined =>
  PREPARED.find(({ source }) => source.path === path);

export class MockSkills {
  readonly #installed = new Map<string, InstalledSkillDto[]>();

  /** The agent already has the first prepared skill. */
  constructor(agentId: string) {
    this.install({ agentId, source: PREPARED[0]!.source });
  }

  list(agentId: string): InstalledSkillDto[] {
    return this.#installed.get(agentId) ?? [];
  }

  /** The name of a prepared skill in the link finds only it. */
  find(link: string): FoundSkillDto[] | ChatsErrorCode {
    if (!/^https:\/\/github\.com\/[^/]+\/[^/]+/.test(link))
      return ChatsErrorCode.SkillLinkInvalid;
    const refusal = Object.keys(REFUSALS).find((part) => link.includes(part));
    if (refusal) return REFUSALS[refusal]!;
    const named = PREPARED.filter(({ name }) => link.includes(name));
    return (named.length ? named : PREPARED).map(summaryOf);
  }

  preview(source: SkillSourceDto): SkillPreviewDto | ChatsErrorCode {
    const skill = preparedAt(source);
    if (!skill) return ChatsErrorCode.SkillNotFound;
    const { files, ...rest } = skill;
    return {
      ...rest,
      instructions: files[SKILL_INSTRUCTIONS_FILE]!.text!,
      files: Object.entries(files).map(
        ([path, { text, isScript = false }]) => ({
          path,
          sizeBytes: text === null ? 48_213 : new Blob([text]).size,
          isScript,
        }),
      ),
    };
  }

  load({ source, file }: LoadSkillFileDto): string | null {
    return preparedAt(source)?.files[file]?.text ?? null;
  }

  install({
    agentId,
    source,
  }: InstallSkillDto): InstalledSkillDto | ChatsErrorCode {
    const skill = preparedAt(source);
    if (!skill) return ChatsErrorCode.SkillNotFound;
    const installed = this.list(agentId);
    const namesake = installed.find(({ name }) => name === skill.name);
    if (namesake)
      return isSameSource(namesake.source, source)
        ? namesake
        : ChatsErrorCode.SkillNameTaken;
    if (installed.length >= SkillLimits.skillsPerAgentMaxCount)
      return ChatsErrorCode.SkillsFull;
    const { allowedTools, hasHooks } = skill;
    const added = {
      ...summaryOf(skill),
      allowedTools,
      hasHooks,
      installedAt: new Date().toISOString(),
    };
    this.#installed.set(
      agentId,
      [...installed, added].sort((a, b) => a.name.localeCompare(b.name)),
    );
    return added;
  }

  remove({ agentId, name }: RemoveSkillDto): void {
    this.#installed.set(
      agentId,
      this.list(agentId).filter((skill) => skill.name !== name),
    );
  }
}
