import type { SkillSourceDto } from '@murr/contracts/daemon/chats';

const SHORT_COMMIT_LENGTH = 7;

export const skillSourceTitle = ({
  owner,
  repo,
  path,
}: SkillSourceDto): string => [owner, repo, path].filter(Boolean).join('/');

export const shortCommit = ({ commit }: SkillSourceDto): string =>
  commit.slice(0, SHORT_COMMIT_LENGTH);

/** Built from checked parts, so it always leads to GitHub. */
export const skillSourceUrl = ({
  owner,
  repo,
  commit,
  path,
}: SkillSourceDto): string => {
  const parts = [owner, repo, 'tree', commit, ...path.split('/')];
  return `https://github.com/${parts.filter(Boolean).map(encodeURIComponent).join('/')}`;
};

export const isSameSource = (a: SkillSourceDto, b: SkillSourceDto): boolean =>
  a.owner === b.owner &&
  a.repo === b.repo &&
  a.commit === b.commit &&
  a.path === b.path;
