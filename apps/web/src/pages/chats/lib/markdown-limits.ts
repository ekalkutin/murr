/** Deeper text takes seconds to parse, and far deeper crashes the tab. */
const MAX_CONTAINER_DEPTH = 32;
/** A list takes two levels of elements, and there is emphasis inside. */
const MAX_TREE_DEPTH = 100;
/** Short rows are filled up to the header, so a small text can be a huge table. */
const MAX_TABLE_CELLS = 10_000;

/** More elements would freeze the page even when they are parsed elsewhere. */
const MAX_TREE_SIZE = 40_000;

const CONTAINER_MARKS = '>-*+[0123456789';

/** What the parser records on every line for each quote, list and footnote. */
const CONTAINER_TOKENS = new Set([
  'blockQuotePrefix',
  'listItemPrefix',
  'listItemIndent',
  'gfmFootnoteDefinition',
  'gfmFootnoteDefinitionIndent',
]);

type State = (code: number | null) => State | undefined;

type TokenizerContext = {
  events: ['enter' | 'exit', { type: string; start: { line: number } }][];
  now: () => { line: number };
};

type Processor = { data: () => object };

const containersOnLine = ({ events, now }: TokenizerContext): number => {
  const { line } = now();
  let containers = 0;
  for (let index = events.length - 1; index >= 0; index--) {
    const [action, token] = events[index]!;
    if (token.start.line < line) break;
    if (action === 'enter' && CONTAINER_TOKENS.has(token.type)) containers++;
  }
  return containers;
};

/** The parser asks it before its own rules, and only where a container may start. */
const depthGuard = {
  tokenize(
    this: TokenizerContext,
    _effects: unknown,
    _ok: State,
    nok: State,
  ): State {
    if (containersOnLine(this) >= MAX_CONTAINER_DEPTH)
      throw new Error('The Markdown is nested too deeply');
    return nok;
  },
};

const depthExtension = {
  document: Object.fromEntries(
    Array.from(CONTAINER_MARKS, (mark) => [mark.charCodeAt(0), depthGuard]),
  ),
};

/** Stops the parser itself: only it knows what is code, a line or a quote. */
export function limitContainerDepth(this: Processor) {
  const data: { micromarkExtensions?: object[] } = this.data();
  (data.micromarkExtensions ??= []).push(depthExtension);
}

type TreeNode = {
  type: string;
  align?: unknown[] | null;
  children?: TreeNode[];
};

/** Counts the cells before the short rows are filled. */
export const limitTableCells = () => (tree: TreeNode) => {
  let cells = 0;
  const nodes = [tree];
  for (let node = nodes.pop(); node; node = nodes.pop()) {
    const { type, align, children = [] } = node;
    if (type === 'table') cells += (align?.length ?? 0) * children.length;
    if (cells > MAX_TABLE_CELLS) throw new Error('The table is too large');
    for (const child of children) nodes.push(child);
  }
};

/** Stops a tree that is deep for other reasons, for example nested emphasis. */
export const limitTreeDepth = () => (tree: TreeNode) => {
  let level = [tree];
  for (let depth = 0; level.length > 0; depth++) {
    if (depth > MAX_TREE_DEPTH) throw new Error('The Markdown is too deep');
    level = level.flatMap(({ children = [] }) => children);
  }
};

export const limitTreeSize = () => (tree: TreeNode) => {
  let size = 0;
  const nodes = [tree];
  for (let node = nodes.pop(); node; node = nodes.pop()) {
    if (++size > MAX_TREE_SIZE) throw new Error('The Markdown is too large');
    for (const child of node.children ?? []) nodes.push(child);
  }
};
