import type { Root } from 'hast';
import { toJsxRuntime, type Components } from 'hast-util-to-jsx-runtime';
import React, { createContext, useContext } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';

import { CodeBlock, CodeBlockContent } from '@murr/ui/primitives/code-block';

import { isSafeUrl } from '../lib/safe-url';

import { RenderBoundary } from './render-boundary';
import { useMarkdown } from './use-markdown';

type Props = {
  children: string;
};

type LinkProps = {
  href?: string;
  children?: React.ReactNode;
};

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

export const renderMarkdown = (tree: Root): React.ReactNode =>
  toJsxRuntime(tree, {
    Fragment,
    jsx,
    jsxs,
    components: COMPONENTS,
    ignoreInvalidStyle: true,
  });

export const MarkdownText: React.FC<Props> = React.memo((props) => {
  const { children } = props;
  const tree = useMarkdown(children);
  const plain = <p className='whitespace-pre-wrap'>{children}</p>;

  if (!tree) return plain;
  return (
    <RenderBoundary fallback={plain}>
      <div className='chat-markdown'>{renderMarkdown(tree)}</div>
    </RenderBoundary>
  );
});
