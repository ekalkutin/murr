import type { ComponentProps } from 'react';

import { Button } from '@murr/ui/primitives/button';
import { Spinner } from '@murr/ui/primitives/spinner';

type Props = ComponentProps<typeof Button> & {
  loading?: boolean;
};

export const LoadingButton = (props: Props) => {
  const { loading = false, disabled, children, ...rest } = props;

  return (
    <Button {...rest} disabled={loading || disabled} aria-busy={loading}>
      {loading && <Spinner aria-hidden='true' data-icon='inline-start' />}
      {children}
    </Button>
  );
};
