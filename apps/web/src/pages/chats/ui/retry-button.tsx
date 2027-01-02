import React from 'react';

import { LinkProblem, type LinkFailure } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

type Props = Pick<React.ComponentProps<typeof Button>, 'size' | 'variant'> & {
  failure: LinkFailure;
  onRetry: () => void;
};

/** An installed app has no browser button to reload an outdated page with. */
export const RetryButton: React.FC<Props> = (props) => {
  const { failure, onRetry, ...rest } = props;
  const t = useMessages('chats');
  const isOutdated = failure.problem === LinkProblem.ClientOutdated;

  return (
    <Button {...rest} onClick={isOutdated ? () => location.reload() : onRetry}>
      {t(isOutdated ? 'reload' : 'retry')}
    </Button>
  );
};
