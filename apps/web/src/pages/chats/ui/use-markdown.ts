import type { Root } from 'hast';
import { useEffect, useMemo, useState } from 'react';

import { MarkdownParser } from '../lib/markdown-parser';
import { parseMarkdown } from '../lib/parse-markdown';

/** Even the worst text of this length is parsed within a frame. */
const SHORT_LENGTH = 300;

const parser = new MarkdownParser(
  () =>
    new Worker(new URL('../lib/markdown-worker.ts', import.meta.url), {
      type: 'module',
    }),
);

const parseShort = (markdown: string): Root | null => {
  try {
    return parseMarkdown(markdown);
  } catch {
    return null;
  }
};

/**
 * `null` if the text has to stay plain. A long text that grows shows its
 * previous part until the next one is ready.
 */
export const useMarkdown = (markdown: string): Root | null => {
  const isShort = markdown.length <= SHORT_LENGTH;
  const short = useMemo(
    () => (isShort ? parseShort(markdown) : undefined),
    [isShort, markdown],
  );
  const ready = isShort ? short : parser.find(markdown);
  const [shown, setShown] = useState<Root | null>(ready ?? null);
  if (ready !== undefined && ready !== shown) setShown(ready);

  const isPending = ready === undefined;
  useEffect(
    () => (isPending ? parser.parse(markdown, setShown) : undefined),
    [isPending, markdown],
  );

  return ready === undefined ? shown : ready;
};
