import type { Nodes, Root } from 'hast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

import {
  limitContainerDepth,
  limitTableCells,
  limitTreeDepth,
  limitTreeSize,
} from './markdown-limits';

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(limitContainerDepth)
  .use(limitTableCells)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(limitTreeDepth)
  .use(limitTreeSize)
  .freeze();

/** HTML in a reply is shown as it is written. Positions only take memory. */
const simplify = (tree: Root): Root => {
  const nodes: Nodes[] = [tree];
  for (let node = nodes.pop(); node; node = nodes.pop()) {
    delete node.position;
    if (!('children' in node)) continue;
    node.children = node.children.map((child) =>
      child.type === 'raw' ? { type: 'text', value: child.value } : child,
    ) as typeof node.children;
    nodes.push(...node.children);
  }
  return tree;
};

/** The only place that knows how Markdown is parsed. Throws over the limits. */
export const parseMarkdown = (markdown: string): Root =>
  simplify(processor.runSync(processor.parse(markdown)));
