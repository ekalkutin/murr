import { describe, expect, it } from 'vitest';

import {
  blockDepth,
  isTooDeepToParse,
  limitTreeDepth,
} from './markdown-limits';

const nestedList = (levels: number, indent = '  ') =>
  Array.from(
    { length: levels },
    (_, level) => `${indent.repeat(level)}- item`,
  ).join('\n');

describe('blockDepth', () => {
  it('counts quotes', () => {
    expect(blockDepth('> > text')).toBe(2);
    expect(blockDepth(`${'>'.repeat(2000)} text`)).toBe(2000);
  });

  it('counts lists nested by indentation', () => {
    expect(blockDepth(nestedList(40))).toBe(40);
    expect(blockDepth(nestedList(40, '\t'))).toBe(40);
    expect(blockDepth('- '.repeat(40) + 'text')).toBe(40);
  });

  it('counts lists inside a quote', () => {
    const quoted = nestedList(10).replaceAll(/^/gm, '> ');
    expect(blockDepth(quoted)).toBe(11);
  });

  it('does not grow with the length of a flat list', () => {
    expect(blockDepth('- item\n'.repeat(500))).toBe(1);
    expect(blockDepth('1. one\n   - two\n'.repeat(500))).toBe(2);
  });

  it('ignores marks that are not at the start of a line or not marks', () => {
    expect(blockDepth('a > b - c\n**bold**\n-5\n2024.5')).toBe(0);
  });
});

it('lets usual replies through and stops ones that freeze the page', () => {
  expect(isTooDeepToParse(nestedList(20))).toBe(false);
  expect(isTooDeepToParse(nestedList(500))).toBe(true);
});

it('stops a tree that is too deep', () => {
  const nest = (levels: number) => {
    let tree: { children?: object[] } = {};
    for (let level = 0; level < levels; level++) tree = { children: [tree] };
    return tree;
  };
  expect(() => limitTreeDepth()(nest(50))).not.toThrow();
  expect(() => limitTreeDepth()(nest(5000))).toThrow();
});
