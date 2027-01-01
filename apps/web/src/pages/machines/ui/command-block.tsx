import type React from 'react';

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
} from '@murr/ui/primitives/code-block';

import { useMessages } from '../../../shared/i18n';

type Props = {
  command: string;
};

export const CommandBlock: React.FC<Props> = (props) => {
  const { command } = props;
  const t = useMessages('machinesPage');

  return (
    <CodeBlock>
      <CodeBlockContent wrap className='pr-10'>
        {command}
      </CodeBlockContent>
      <CodeBlockActions className='opacity-100!'>
        <CodeBlockCopyButton value={command} aria-label={t('copy')} />
      </CodeBlockActions>
    </CodeBlock>
  );
};
