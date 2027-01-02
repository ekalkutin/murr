import {
  ChatsErrorCode,
  type SkillSourceDto,
} from '@murr/contracts/daemon/chats';

import type { RepositoryRefs } from '../domain/skill-link.js';
import { SkillException } from '../domain/skill.exception.js';

type Repository = Pick<SkillSourceDto, 'owner' | 'repo'>;
type Limits = Readonly<{ maxBytes: number; timeoutMs: number }>;

const MEGABYTE = 1024 * 1024;
const REFS_LIMITS = { maxBytes: 20 * MEGABYTE, timeoutMs: 30_000 };
const ARCHIVE_LIMITS = { maxBytes: 100 * MEGABYTE, timeoutMs: 5 * 60_000 };
const MAX_REDIRECTS = 5;
/** На второй ведут ссылки на архивы. */
const ORIGINS = ['https://github.com', 'https://codeload.github.com'];

/**
 * Открытые репозитории, без входа пользователя. Ветки узнаёт по протоколу git, а
 * не через API: у того без входа 60 запросов в час.
 */
export class GitHub {
  constructor(private readonly fetch: typeof globalThis.fetch) {}

  public async refsOf({ owner, repo }: Repository): Promise<RepositoryRefs> {
    const answer = await this.download(
      `https://github.com/${owner}/${repo}.git/git-upload-pack`,
      REFS_LIMITS,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/x-git-upload-pack-request',
          'git-protocol': 'version=2',
        },
        body: LIST_REFS,
      },
    );
    return parseRefs(answer);
  }

  /** Архив `.tar.gz`. */
  public archiveOf({ owner, repo, commit }: SkillSourceDto): Promise<Buffer> {
    return this.download(
      `https://github.com/${owner}/${repo}/archive/${commit}.tar.gz`,
      ARCHIVE_LIMITS,
    );
  }

  private async download(
    url: string,
    { maxBytes, timeoutMs }: Limits,
    request: RequestInit = {},
  ): Promise<Buffer> {
    try {
      const response = await this.request(url, {
        ...request,
        signal: AbortSignal.timeout(timeoutMs),
      });
      // Про закрытый репозиторий GitHub отвечает так же, как про чужой адрес.
      if ([401, 403, 404].includes(response.status))
        throw new SkillException(ChatsErrorCode.SkillSourceNotFound);
      if (!response.ok || !response.body)
        throw new Error(`HTTP ${response.status} from GitHub`);

      return await readUpTo(maxBytes, response.body);
    } catch (error) {
      if (error instanceof SkillException) throw error;
      throw new SkillException(ChatsErrorCode.SkillSourceUnavailable, {
        cause: error,
      });
    }
  }

  /** Сам `fetch` ушёл бы на любой адрес, а POST превратил бы в GET. */
  private async request(url: string, init: RequestInit): Promise<Response> {
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      if (!ORIGINS.includes(new URL(url).origin))
        throw new Error('GitHub redirected to another site');
      const response = await this.fetch(url, { ...init, redirect: 'manual' });
      const location = response.headers.get('location');
      if (response.status < 300 || response.status >= 400 || !location)
        return response;
      await response.body?.cancel();
      url = new URL(location, url).href;
    }
    throw new Error('GitHub redirected too many times');
  }
}

const readUpTo = async (
  maxBytes: number,
  body: ReadableStream<Uint8Array>,
): Promise<Buffer> => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size > maxBytes)
      throw new SkillException(ChatsErrorCode.SkillSourceTooLarge);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

/** Строка протокола git: впереди её длина вместе с самой длиной. */
const toLine = (text: string): string =>
  `${(text.length + 4).toString(16).padStart(4, '0')}${text}`;

const LIST_REFS = [
  toLine('command=ls-refs\n'),
  '0001',
  toLine('peel\n'),
  toLine('ref-prefix HEAD\n'),
  toLine('ref-prefix refs/heads/\n'),
  toLine('ref-prefix refs/tags/\n'),
  '0000',
].join('');

const REF_LINE =
  /^(?<commit>[\da-f]{40}) (?:refs\/(?<kind>heads|tags)\/)?(?<name>\S+)(?:.* peeled:(?<peeled>[\da-f]{40}))?/;

const parseRefs = (answer: Buffer): RepositoryRefs => {
  const branches = new Map<string, string>();
  const tags = new Map<string, string>();
  for (const line of linesOf(answer)) {
    const ref = REF_LINE.exec(line)?.groups;
    if (!ref) continue;
    // Тег с описанием указывает на себя, а commit идёт после `peeled`.
    (ref.kind === 'tags' ? tags : branches).set(
      ref.name!,
      ref.peeled ?? ref.commit!,
    );
  }
  return new Map([...tags, ...branches]);
};

const linesOf = function* (answer: Buffer): Generator<string> {
  for (let start = 0; start < answer.length;) {
    const length = Number.parseInt(
      answer.toString('latin1', start, start + 4),
      16,
    );
    if (Number.isNaN(length)) throw new Error('GitHub sent a broken answer');
    if (length > 4) yield answer.toString('utf8', start + 4, start + length);
    start += Math.max(length, 4);
  }
};
