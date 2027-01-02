import type { SkillFileDto } from '@murr/contracts/daemon/chats';

export const SKILL_INSTRUCTIONS_FILE = 'SKILL.md';

const rankOf = ({ path, isScript }: SkillFileDto): number => {
  if (path === SKILL_INSTRUCTIONS_FILE) return 0;
  return isScript ? 1 : 2;
};

/** What can do something comes before what can only be read. */
export const sortSkillFiles = (files: SkillFileDto[]): SkillFileDto[] =>
  files.toSorted(
    (a, b) => rankOf(a) - rankOf(b) || a.path.localeCompare(b.path),
  );
