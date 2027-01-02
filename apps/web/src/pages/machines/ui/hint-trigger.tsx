import type React from 'react';

type Props = React.ComponentProps<'button'>;

export const HintTrigger: React.FC<Props> = (props) => (
  <button
    type='button'
    className='relative rounded-sm text-left underline decoration-current/40 decoration-dotted underline-offset-4 hover:decoration-current pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:-top-4 pointer-coarse:after:-bottom-2'
    {...props}
  />
);
