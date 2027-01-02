import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { MarkdownText } from './markdown-text';

const render = (markdown: string) =>
  renderToStaticMarkup(createElement(MarkdownText, null, markdown));

describe('MarkdownText', () => {
  it('links only to web pages and mail', () => {
    expect(render('[a](https://a.b)')).toContain('href="https://a.b"');
    expect(render('[a](mailto:a@b.c)')).toContain('href="mailto:a@b.c"');
    for (const url of [
      'javascript:alert(1)',
      '//a.b',
      '/settings',
      '#top',
      'murr://chats',
      'file:///etc/passwd',
    ]) {
      expect(render(`[text](${url})`)).not.toContain('<a');
      expect(render(`[text](${url})`)).toContain('text');
    }
  });

  it('shows an image as a link, but not inside another one', () => {
    expect(render('![cat](https://a.b/c.png)')).toContain(
      'href="https://a.b/c.png"',
    );
    const inside = render('[![cat](https://a.b/c.png)](https://a.b)');
    expect(inside.match(/<a /g)).toHaveLength(1);
    expect(inside).toContain('cat');
  });
});

/** In the page `RenderBoundary` catches the error and shows plain text. */
const isRefused = (markdown: string) => {
  try {
    render(markdown);
    return false;
  } catch {
    return true;
  }
};

const lines = (count: number, line: (index: number) => string) =>
  Array.from({ length: count }, (_, index) => line(index)).join('\n');

const nestedList = (levels: number, indent = '  ', mark = '-') =>
  lines(levels, (level) => `${indent.repeat(level)}${mark} item`);

const fenced = (code: string) => `**Log**\n\n\`\`\`\n${code}\n\`\`\`\n`;

describe('nesting', () => {
  it.each([
    ['quotes', (levels: number) => `${'>'.repeat(levels)} text`],
    ['quotes with spaces', (levels: number) => `${'> '.repeat(levels)}text`],
    ['a list', (levels: number) => nestedList(levels)],
    ['a list with tabs', (levels: number) => nestedList(levels, '\t')],
    ['a numbered list', (levels: number) => nestedList(levels, '   ', '1.')],
    ['a list on one line', (levels: number) => `${'- '.repeat(levels)}text`],
    [
      'a list in quotes',
      (levels: number) =>
        nestedList(levels - 16).replaceAll(/^/gm, '> '.repeat(16)),
    ],
    [
      'quotes in a footnote',
      (levels: number) => `[^a]: ${'>'.repeat(levels - 1)} text\n\n[^a]`,
    ],
  ])('allows 32 levels of %s', (_, nest) => {
    expect(isRefused(nest(32))).toBe(false);
    expect(isRefused(nest(33))).toBe(true);
    expect(isRefused(nest(2000))).toBe(true);
  });

  it('is found after any line break and a byte order mark', () => {
    const quotes = `${'>'.repeat(40)} text`;
    expect(isRefused(`Log:\r${quotes}`)).toBe(true);
    expect(isRefused(`Log:\r\n${quotes}`)).toBe(true);
    expect(isRefused(`\uFEFF${quotes}`)).toBe(true);
    expect(isRefused(nestedList(500).replaceAll('\n', '\r'))).toBe(true);
  });

  it('is found after code that has ended', () => {
    const quotes = `${'>'.repeat(40)} text`;
    expect(isRefused(`${fenced('a')}\n${quotes}`)).toBe(true);
    expect(isRefused(`> \`\`\`\n\n${quotes}`)).toBe(true);
    expect(isRefused(`- \`\`\`\n\n${quotes}`)).toBe(true);
    expect(isRefused(`<!--\n\`\`\`\n-->\n${quotes}`)).toBe(true);
  });

  it.each([
    ['marks of a quote', '>'.repeat(40)],
    ['a long line of marks', '- '.repeat(40)],
    ['stairs', lines(40, (level) => `${'  '.repeat(level)}- step`)],
    ['a pyramid', lines(40, (level) => '* '.repeat(level + 1))],
  ])('does not count %s in code', (_, code) => {
    for (const markdown of [
      fenced(code),
      fenced(code).replaceAll('```', '~~~'),
      `**Log**\n\n\`\`\`\n${code}`,
      `**Log**\n\n${code.replaceAll(/^/gm, '    ')}`,
      `**Log**\n\n- \`\`\`\n${code.replaceAll(/^/gm, '  ')}\n  \`\`\``,
    ])
      expect(render(markdown)).toContain('<strong>Log</strong>');
  });

  it('does not count a line across the page', () => {
    for (const mark of ['- ', '* ', '-', '*'])
      expect(render(`**a**\n\n${mark.repeat(80)}\n\nb`)).toContain('<hr/>');
  });

  it('does not grow with the length of a flat list', () => {
    expect(isRefused('- item\n'.repeat(500))).toBe(false);
    expect(isRefused('1. one\n   - two\n'.repeat(500))).toBe(false);
  });
});

describe('tables', () => {
  const table = (columns: number, rows: number, row = '|a') =>
    `|${'a|'.repeat(columns)}\n|${'-|'.repeat(columns)}\n${`${row}\n`.repeat(rows)}`;

  it('shows a long table', () => {
    expect(render(table(3, 2000, '|x|y|z|'))).toContain('<table>');
  });

  it('refuses a table that grows when its rows are filled', () => {
    expect(isRefused(table(99, 99))).toBe(false);
    expect(isRefused(table(101, 101))).toBe(true);
    expect(isRefused(table(1000, 1000))).toBe(true);
  });

  it('counts all tables of a reply together', () => {
    expect(isRefused(`${table(60, 60)}\n`.repeat(4))).toBe(true);
  });

  it('does not count a table in code', () => {
    expect(isRefused(fenced(table(200, 200)))).toBe(false);
  });
});
