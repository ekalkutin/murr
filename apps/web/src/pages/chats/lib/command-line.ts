const PART = /"([^"]*)"|'([^']*)'|[^\s"']+/g;
const WORD = /(?:"[^"]*"|'[^']*'|[^\s"'])+/g;

/** A backslash is an ordinary character, as in the paths of Windows. */
export const splitCommandLine = (line: string): string[] =>
  (line.match(WORD) ?? []).map((word) =>
    word.replace(
      PART,
      (part, double?: string, single?: string) => double ?? single ?? part,
    ),
  );

const quote = (word: string): string => {
  if (word && !/[\s"']/.test(word)) return word;
  return word
    .split('"')
    .map((part) => `"${part}"`)
    .join(`'"'`);
};

export const joinCommandLine = (words: string[]): string =>
  words.map(quote).join(' ');

/** A quote without a pair would silently fall out of the command. */
export const isCommandLine = (line: string): boolean =>
  !/["']/.test(line.replace(/"[^"]*"|'[^']*'/g, ''));
