/** Deeper text takes seconds to parse, and far deeper crashes the tab. */
const MAX_BLOCK_DEPTH = 32;
/** A list takes two levels of elements, and there is emphasis inside. */
const MAX_TREE_DEPTH = 100;

const TAB_WIDTH = 4;
const LINE_START = /^(?:[ \t]|>|(?:[-*+]|\d{1,9}[.)])(?=[ \t]|$))+/;
const LINE_START_TOKEN = /[ \t]|>|[-*+]|\d{1,9}[.)]/g;

/** Counts nested quotes and lists before parsing. May be a little too high. */
export const blockDepth = (markdown: string): number => {
  /** Columns where the lists that are still open begin. */
  const lists: number[] = [];
  let deepest = 0;
  for (const line of markdown.split('\n')) {
    let column = 0;
    let quotes = 0;
    for (const token of LINE_START.exec(line)?.[0].match(LINE_START_TOKEN) ??
      []) {
      if (token === '>') quotes++;
      else if (token.trim()) {
        while ((lists.at(-1) ?? -1) >= column) lists.pop();
        lists.push(column);
      }
      column +=
        token === '\t' ? TAB_WIDTH - (column % TAB_WIDTH) : token.length;
    }
    deepest = Math.max(deepest, quotes + lists.length);
  }
  return deepest;
};

export const isTooDeepToParse = (markdown: string): boolean =>
  blockDepth(markdown) > MAX_BLOCK_DEPTH;

type TreeNode = { children?: TreeNode[] };

/** Stops a tree that is deep for other reasons, for example nested emphasis. */
export const limitTreeDepth = () => (tree: TreeNode) => {
  let level = [tree];
  for (let depth = 0; level.length > 0; depth++) {
    if (depth > MAX_TREE_DEPTH) throw new Error('The Markdown is too deep');
    level = level.flatMap(({ children = [] }) => children);
  }
};
