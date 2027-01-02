import React from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { CodeBlock, CodeBlockContent } from '@murr/ui/primitives/code-block';

type Props = {
  children: string;
};

const PLUGINS = [remarkGfm];

const COMPONENTS: Components = {
  a: ({ href, children }) => (
    <a href={href} target='_blank' rel='noreferrer'>
      {children}
    </a>
  ),
  // An address in a reply must not make the browser load something by itself.
  img: ({ src, alt }) => (
    <a href={src} target='_blank' rel='noreferrer'>
      {alt || src}
    </a>
  ),
  pre: ({ children }) => (
    <CodeBlock size='sm'>
      <CodeBlockContent>{children}</CodeBlockContent>
    </CodeBlock>
  ),
  table: ({ children }) => (
    <div className='overflow-x-auto'>
      <table>{children}</table>
    </div>
  ),
};

/** The only place that knows how Markdown is parsed. */
export const MarkdownText: React.FC<Props> = React.memo((props) => {
  const { children } = props;

  return (
    <div className='chat-markdown'>
      <Markdown remarkPlugins={PLUGINS} components={COMPONENTS}>
        {children}
      </Markdown>
    </div>
  );
});
