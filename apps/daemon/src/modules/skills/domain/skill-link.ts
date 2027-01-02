import {
  ChatsErrorCode,
  skillSourceSchema,
  type SkillSourceDto,
} from '@murr/contracts/daemon/chats';

import { SkillException } from './skill.exception.js';

const HOSTS = ['github.com', 'www.github.com'];
const SKILL_FILE_END = /(?:^|\/)SKILL\.md$/;
const COMMIT = /^[\da-f]{7,40}$/;

/** Ветки и теги с их commit. Ветка по умолчанию записана как `HEAD`. */
export type RepositoryRefs = ReadonlyMap<string, string>;

export type SkillLink = Readonly<{
  owner: string;
  repo: string;
  /** Ветка или тег и папка в нём: где кончается имя ветки, скажут только refs. */
  target: string | null;
}>;

export const parseSkillLink = (text: string): SkillLink => {
  const url = URL.parse(
    /^https?:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`,
  );
  if (!url || !HOSTS.includes(url.hostname)) throw invalid();

  const [owner = '', repoName = '', view, ...rest] = partsOf(url.pathname);
  const repo = repoName.replace(/\.git$/, '');
  const isRepository = skillSourceSchema
    .pick({ owner: true, repo: true })
    .safeParse({ owner, repo }).success;
  if (!isRepository) throw invalid();
  if (!view) return { owner, repo, target: null };

  const target = rest.join('/');
  if (view === 'tree' && target) return { owner, repo, target };
  if (view === 'blob' && SKILL_FILE_END.test(target))
    return { owner, repo, target: target.replace(SKILL_FILE_END, '') };
  throw invalid();
};

/** На какой commit и папку ведёт ссылка. */
export const resolveSkillLink = (
  { owner, repo, target }: SkillLink,
  refs: RepositoryRefs,
): SkillSourceDto => {
  // В имени ветки бывают `/`, подходит самое длинное.
  const ref =
    target === null
      ? 'HEAD'
      : [...refs.keys()]
          .filter((name) => `${target}/`.startsWith(`${name}/`))
          .toSorted((a, b) => b.length - a.length)[0];
  const commit = ref && refs.get(ref);
  if (!commit) {
    // Среди commit репозитория GitHub показывает и те, что сделаны в чужих fork.
    if (target && COMMIT.test(target.split('/')[0]!)) throw invalid();
    throw new SkillException(ChatsErrorCode.SkillSourceNotFound);
  }

  const path = target?.slice(ref.length + 1) ?? '';
  const source = skillSourceSchema.safeParse({ owner, repo, commit, path });
  if (!source.success) throw invalid();
  return source.data;
};

const partsOf = (path: string): string[] => {
  try {
    return path.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    throw invalid();
  }
};

const invalid = () => new SkillException(ChatsErrorCode.SkillLinkInvalid);
