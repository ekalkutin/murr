import type { Root } from 'hast';

import { parseMarkdown } from './parse-markdown';

/** The first one has no tree: the worker has started and waits for work. */
export type MarkdownWorkerMessage =
  | { isReady: true }
  /** `null` if the text is over the limits. */
  | { isReady?: false; tree: Root | null };

const post = (message: MarkdownWorkerMessage) => self.postMessage(message);

const parse = (markdown: string): Root | null => {
  try {
    return parseMarkdown(markdown);
  } catch {
    return null;
  }
};

self.onmessage = ({ data }: MessageEvent<string>) =>
  post({ tree: parse(data) });

post({ isReady: true });
