import { ArrowRight } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';
import { Spinner } from '@murr/ui/primitives/spinner';

type Props = {
  children: React.ReactNode;
  disabled: boolean;
  pending: boolean;
};

export const SubmitButton: React.FC<Props> = (props) => {
  const { children, disabled, pending } = props;

  return (
    <Button
      type='submit'
      disabled={disabled || pending}
      aria-busy={pending}
      className='mt-4 ml-auto flex h-10 w-fit cursor-pointer transition-colors gap-2 rounded-full px-4 has-data-[icon=inline-end]:pr-4 text-[15px]'
    >
      {children}
      {pending ? (
        <Spinner aria-hidden data-icon='inline-end' />
      ) : (
        <ArrowRight aria-hidden data-icon='inline-end' />
      )}
    </Button>
  );
};
