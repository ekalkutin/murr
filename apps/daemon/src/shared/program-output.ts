import { homedir } from 'node:os';
import { stripVTControlCharacters } from 'node:util';

const LENGTH_LIMIT = 2_000;
/** В длинных строках обычно лежат данные запроса, а не причина сбоя. */
const LINE_LIMIT = 300;
const HIDDEN = '[hidden]';

const REPLACEMENTS: [RegExp, string][] = [
  [/-----BEGIN [^-]*PRIVATE KEY-----[^-]*(?:-----END [^-]*-----)?/g, HIDDEN],
  [/\b((?:set-)?cookie|authorization)(["']?\s*[:=]).*/gi, `$1$2 ${HIDDEN}`],
  [/\b(Bearer\s+)[\w.~+/=-]{6,}/gi, `$1${HIDDEN}`],
  // token=…, "apiKey": "…", OPENAI_API_KEY=…
  [
    /((?:token|secret|password|passwd|api[-_]?key|credentials?)[\w-]*\\?["']?\s*[:=]\s*\\?["']?)[^\s"'\\,;&]{6,}/gi,
    `$1${HIDDEN}`,
  ],
  [/([?&](?:code|state|key|sig|signature)=)[^\s&"']+/gi, `$1${HIDDEN}`],
  [/(:\/\/)[^\s/@]+@/g, `$1${HIDDEN}@`],
  [/\bsk-[\w-]{8,}/g, HIDDEN],
  [/\b(?:gh[oprsu]|github_pat|glpat|npm|xox[abprs])[-_][\w-]{10,}/g, HIDDEN],
  [/\bAKIA[A-Z\d]{16}\b/g, HIDDEN],
  [/\beyJ[\w-]+\.[\w-]+(?:\.[\w-]+)?/g, HIDDEN],
];

/** Скрывает то, что похоже на ключи, и имя пользователя в путях. */
export const redact = (text: string): string => {
  const home = new RegExp(`${RegExp.escape(homedir())}(?![\\w.-])`, 'g');

  return REPLACEMENTS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    text.replace(home, '~'),
  );
};

/**
 * Конец вывода чужой программы для журнала. Обрезаем уже очищенный текст:
 * половину ключа было бы не узнать.
 */
export const outputForLog = (output: string): string =>
  redact(stripVTControlCharacters(output))
    .split('\n')
    .map((line) =>
      line.length > LINE_LIMIT ? `${line.slice(0, LINE_LIMIT)}…` : line,
    )
    .join('\n')
    .slice(-LENGTH_LIMIT)
    .trim();
