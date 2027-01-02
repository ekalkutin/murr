import type React from 'react';

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
} from '@murr/ui/primitives/code-block';

type Props = {
  command: string;
  copyLabel: string;
};

export const CommandBlock: React.FC<Props> = (props) => {
  const { command, copyLabel } = props;

  return (
    <CodeBlock>
      <CodeBlockContent wrap className='pr-10 pointer-coarse:pr-12'>
        {command}
      </CodeBlockContent>
      <CodeBlockActions className='opacity-100! pointer-coarse:top-0.5! pointer-coarse:end-0.5!'>
        <CodeBlockCopyButton value={command} aria-label={copyLabel} />
      </CodeBlockActions>
    </CodeBlock>
  );
};
