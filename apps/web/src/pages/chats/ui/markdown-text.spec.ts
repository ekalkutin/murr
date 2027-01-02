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

  it('shows text that is nested too deeply as it is', () => {
    const quotes = `${'>'.repeat(2000)} text`;
    expect(render(quotes)).not.toContain('<blockquote');
    expect(render('> text')).toContain('<blockquote');
  });
});
