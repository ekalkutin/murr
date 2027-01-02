import React, { createContext, useContext } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { CodeBlock, CodeBlockContent } from '@murr/ui/primitives/code-block';

import {
  limitContainerDepth,
  limitTableCells,
  limitTreeDepth,
} from '../lib/markdown-limits';
import { isSafeUrl } from '../lib/safe-url';

import { RenderBoundary } from './render-boundary';

type Props = {
  children: string;
};

type LinkProps = {
  href?: string;
  children?: React.ReactNode;
};

const REMARK_PLUGINS = [remarkGfm, limitContainerDepth, limitTableCells];
const REHYPE_PLUGINS = [limitTreeDepth];

const InsideLink = createContext(false);

const SafeLink: React.FC<LinkProps> = (props) => {
  const { href, children } = props;
  const isInsideLink = useContext(InsideLink);

  if (isInsideLink || !isSafeUrl(href)) return children;
  return (
    <InsideLink value={true}>
      <a href={href} target='_blank' rel='noreferrer'>
        {children}
      </a>
    </InsideLink>
  );
};

const COMPONENTS: Components = {
  a: ({ href, children }) => <SafeLink href={href}>{children}</SafeLink>,
  // An address in a reply must not make the browser load something by itself.
  img: ({ src, alt }) => <SafeLink href={src}>{alt || src}</SafeLink>,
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

/** `SafeLink` checks addresses and still needs the original for its text. */
const keepUrl = (url: string): string => url;

/**
 * The only place that knows how Markdown is parsed.
 * The limits throw, and then the message is shown as plain text.
 */
export const MarkdownText: React.FC<Props> = React.memo((props) => {
  const { children } = props;

  return (
    <RenderBoundary
      fallback={<p className='whitespace-pre-wrap'>{children}</p>}
    >
      <div className='chat-markdown'>
        <Markdown
          remarkPlugins={REMARK_PLUGINS}
          rehypePlugins={REHYPE_PLUGINS}
          components={COMPONENTS}
          urlTransform={keepUrl}
        >
          {children}
        </Markdown>
      </div>
    </RenderBoundary>
  );
});
