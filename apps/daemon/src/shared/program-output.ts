import { homedir } from 'node:os';
import { stripVTControlCharacters } from 'node:util';

/** Столько последних символов вывода просматривает outputForLog(). */
export const OUTPUT_SEARCH_LENGTH = 20_000;
/** Длиннее любого ключа. */
const SECRET_LENGTH = 8_000;
const LENGTH_LIMIT = 2_000;
/** В середине длинной строки обычно данные запроса, а причина сбоя с краю. */
const LINE_EDGE_LENGTH = 150;
const SHORTEST_SECRET = 6;
const HIDDEN = '[hidden]';

// Повторы в выражениях ограничены: иначе на длинной строке без пробелов поиск
// занимает секунды.
const SECRET_NAME =
  '(?:token|secret|password|passwd|credential|signature|(?:api|private|access)[-_]?key|code[-_]?verifier|[-_](?:pass|pat|auth)(?![a-z]))[\\w-]{0,40}';
const HEADER_NAME = '(?:cookie|authorization)';
/** Ещё бывают пары `'name', 'value'` и `"name":"…","value":"…"`. */
const SEPARATOR = `(?:\\\\?["'])?\\s*[:=]\\s*|\\\\?["']\\s*,\\s*(?:\\\\?["']?value\\\\?["']?\\s*[:=]\\s*)?`;
/** До парной кавычки, а если её нет, до конца строки. */
const QUOTED = `(?<quote>\\\\?["'])(?<quoted>(?:\\\\.|.)*?)(?=\\k<quote>|$)`;
const UNQUOTED = `[^\\s"'\\\\,;&]{${SHORTEST_SECRET},}`;

const NAMED_SECRET = new RegExp(
  `(?<label>${SECRET_NAME}(?:${SEPARATOR})|--[\\w-]{0,40}${SECRET_NAME}\\s+)(?:${QUOTED}|(?<plain>${UNQUOTED}))`,
  'gim',
);
const HEADER = new RegExp(
  `(?<label>${HEADER_NAME}(?:${SEPARATOR}))(?:${QUOTED}|(?<plain>.+))`,
  'gim',
);
/** Массив или объект с данными, а не скобка из `Unexpected token: {`. */
const SECRET_LIST = new RegExp(
  `((?:${SECRET_NAME}|${HEADER_NAME})\\\\?["']?\\s*[:=]\\s*)[[{]\\s*(?:\\\\?["']|[\\w-]+\\s*[:,\\]])[^\\]}]*`,
  'gi',
);
const SCHEME = /\b(Bearer|Basic)(\s+)([\w.~+/=-]{6,})/gi;
/** Код входа. Коды ошибок пишут одним регистром: `ENOENT`, `invalid_grant`. */
const SIGN_IN_CODE =
  /\b(code\\?["']?\s*[:=]\s*\\?["']?)(?!(?:[A-Z\d_]+|[a-z_]+)(?![\w.~%+/#-]))[\w.~%+/#-]{12,}/g;
const QUERY_SECRET = /([?&#](?:code|state|key|sig|signature|auth)=)[^\s&"']+/gi;
/** Пароль бывает с `/` и пробелом, но `host:3000/@scope` — не пароль. */
const URL_CREDENTIALS =
  /(:\/\/)(?:[^\s/"']{1,500}|[^\s/:@"']{0,100}:(?!\d{1,5}(?:[/\s,;)?#]|$))(?=\S)[^\n@"']{1,200})@/g;

const PRIVATE_KEY =
  /-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----(?:[\s\S]*?-----END [A-Z ]{0,40}-----|[\s\S]*)/g;
const PRIVATE_KEY_WITHOUT_START =
  /^[\s\S]*?-----END [A-Z ]{0,40}PRIVATE KEY-----/;
const KNOWN_KEYS = [
  /\bsk-[\w-]{8,}/g,
  /\b(?:(?:sk|pk|rk)_(?:live|test)|rt|hf|gh[oprsu]|github_pat|npm)_[\w.-]{10,}/g,
  /\b(?:glpat|xox[abeprs])-[\w-]{10,}/g,
  /\bA(?:KIA|SIA)[A-Z\d]{16}\b/g,
  /\bAIza[\w-]{30,}/g,
  /\beyJ[\w-]{5,}(?:\.[\w-]*){0,4}/g,
];
const LONG_RUN = /[\w+-]{40,}/g;

const WORD = /^(?=.{1,24}$)[A-Z]?[a-z]+(?:_[a-z]+)*\W*$/;
const COUNTER_NAME = /tokens|limit|count/i;
const SMALL_NUMBER = /^\d{1,9}\W*$/;
const SCHEME_NAME = /^(?:basic|bearer|digest|token)\b/i;

const isWord = (value: string): boolean => WORD.test(value);

/** `Unexpected token: identifier` и `input_tokens: 1234` — не ключи. */
const isReadable = (label: string, value: string): boolean => {
  if (/pass/i.test(label)) return false;
  return (
    (COUNTER_NAME.test(label) && SMALL_NUMBER.test(value)) ||
    (!label.trimEnd().endsWith('=') && isWord(value))
  );
};

/** `Authorization: failed because…` — объяснение, а не заголовок. */
const isExplanation = (value: string): boolean =>
  !SCHEME_NAME.test(value) && value.split(/\s+/, 2).every(isWord);

const hideValues = (
  text: string,
  pattern: RegExp,
  isSafe: (label: string, value: string) => boolean,
): string =>
  text.replace(pattern, (match: string, ...rest: unknown[]) => {
    const { label, quote, quoted, plain } = rest.at(-1) as Record<
      string,
      string | undefined
    >;
    const isKept =
      plain === undefined
        ? quoted!.length < SHORTEST_SECRET
        : isSafe(label!, plain);

    return isKept ? match : `${label}${quote ?? ''}${HIDDEN}`;
  });

const looksRandom = (run: string): boolean =>
  /[a-z]/.test(run) && /[A-Z]/.test(run) && /\d/.test(run);

/** Домашняя папка ещё встречается в URL и в именах папок Claude Code. */
const hideHome = (text: string): string => {
  const home = homedir();
  const path = [home, encodeURIComponent(home)].map(RegExp.escape).join('|');
  const folderName = RegExp.escape(home.replace(/[^a-z\d]/gi, '-'));

  return text
    .replace(new RegExp(`(?:${path})(?![\\w.-])`, 'gi'), '~')
    .replace(new RegExp(`(?<![\\w-])${folderName}(?![\\w.])`, 'g'), '~')
    .replace(
      /(?:\b[a-z]:|\/mnt\/[a-z])[\\/]{1,2}Users[\\/]{1,2}[^\\/\s"':]+/gi,
      '~',
    );
};

/** Скрывает то, что похоже на ключи, и имя пользователя в путях. */
export const redact = (text: string): string => {
  // Порядок важен: сначала ключи и списки целиком, потом отдельные значения.
  let result = hideHome(text)
    .replace(PRIVATE_KEY, HIDDEN)
    .replace(PRIVATE_KEY_WITHOUT_START, HIDDEN)
    .replace(URL_CREDENTIALS, `$1${HIDDEN}@`)
    .replace(SECRET_LIST, `$1${HIDDEN}`);
  result = hideValues(result, HEADER, (_, value) => isExplanation(value));
  result = hideValues(result, NAMED_SECRET, isReadable)
    .replace(SCHEME, (match, scheme: string, space: string, value: string) =>
      isWord(value) ? match : `${scheme}${space}${HIDDEN}`,
    )
    .replace(SIGN_IN_CODE, `$1${HIDDEN}`)
    .replace(QUERY_SECRET, `$1${HIDDEN}`);

  return KNOWN_KEYS.reduce(
    (hidden, pattern) => hidden.replace(pattern, HIDDEN),
    result,
  ).replace(LONG_RUN, (run) => (looksRandom(run) ? HIDDEN : run));
};

/** Для ошибок о настройках: в кавычках там значения, и ключ не узнать. */
export const hideQuoted = (text: string): string =>
  text.replace(/(["`]|(?<!\w)')(?:\\.|(?!\1).)*\1?/g, HIDDEN);

/** Конец вывода чужой программы для журнала. */
export const outputForLog = (output: string): string => {
  const end = output.slice(-OUTPUT_SEARCH_LENGTH);
  const lines = redact(stripVTControlCharacters(end)).split('\n');

  // Строка без начала может начаться с половины ключа, которую не узнать.
  // Поэтому берём только её конец, причём после последнего скрытого места:
  // на нём строка могла стать короткой.
  if (end.length < output.length) {
    const firstLineLength = `${end}\n`.indexOf('\n');
    const firstLine = lines.shift()!;
    if (firstLineLength > SECRET_LENGTH)
      lines.unshift(
        `…${firstLine.split(HIDDEN).at(-1)!.slice(-LINE_EDGE_LENGTH)}`,
      );
  }

  return lines.map(shorten).join('\n').slice(-LENGTH_LIMIT).trim();
};

const shorten = (line: string): string =>
  line.length > 2 * LINE_EDGE_LENGTH
    ? `${line.slice(0, LINE_EDGE_LENGTH)}…${line.slice(-LINE_EDGE_LENGTH)}`
    : line;
