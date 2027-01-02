import type React from 'react';

import { revealHidden } from '../lib/reveal-hidden';

type Props = {
  label: string;
  text: string;
};

/** Plain, so that nothing in it is hidden, loaded or clicked. */
export const ForeignText: React.FC<Props> = (props) => {
  const { label, text } = props;

  return (
    <pre
      tabIndex={0}
      aria-label={label}
      className='max-h-[50dvh] overflow-y-auto p-3 font-mono text-[13px]/5 wrap-anywhere whitespace-pre-wrap focus-visible:-outline-offset-1'
    >
      {revealHidden(text)}
    </pre>
  );
};
