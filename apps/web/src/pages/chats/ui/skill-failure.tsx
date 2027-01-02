import type React from 'react';

import type { ChatsErrorCode } from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

import { useSkillReason } from './use-skill-reason';

type Props = {
  code: ChatsErrorCode;
  onRetry: () => void;
};

/** Takes the place of what did not load. */
export const SkillFailure: React.FC<Props> = (props) => {
  const { code, onRetry } = props;
  const reasonOf = useSkillReason();
  const t = useMessages('chats');

  return (
    <div role='alert' className='flex flex-col items-start gap-3'>
      <p className='text-[15px]/5.5 text-muted-foreground'>{reasonOf(code)}</p>
      <Button variant='secondary' size='sm' onClick={onRetry}>
        {t('retry')}
      </Button>
    </div>
  );
};
