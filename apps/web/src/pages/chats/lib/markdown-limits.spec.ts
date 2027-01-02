import { expect, it } from 'vitest';

import { limitTreeDepth } from './markdown-limits';

it('stops a tree that is too deep', () => {
  const nest = (levels: number) => {
    let tree: Parameters<ReturnType<typeof limitTreeDepth>>[0] = { type: 'a' };
    for (let level = 0; level < levels; level++)
      tree = { type: 'a', children: [tree] };
    return tree;
  };
  expect(() => limitTreeDepth()(nest(50))).not.toThrow();
  expect(() => limitTreeDepth()(nest(5000))).toThrow();
});
