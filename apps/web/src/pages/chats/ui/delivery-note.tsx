import { ClockIcon, LoaderIcon, TriangleAlertIcon } from 'lucide-react';
import type React from 'react';

import { MessageDelivery } from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

type LostDelivery = Extract<
  MessageDelivery,
  typeof MessageDelivery.Undelivered | typeof MessageDelivery.Unknown
>;

type Props = {
  delivery: LostDelivery;
  isDisabled: boolean;
  onResend: () => void;
};

const NOTE =
  'flex max-w-chat-bubble items-start self-end gap-1.5 px-3 text-[13px]/5';

export const SendingNote: React.FC = () => {
  const t = useMessages('chats');

  return (
    <p className={`${NOTE} text-muted-foreground`}>
      <LoaderIcon aria-hidden className='mt-0.75 size-3.5 animate-spin' />
      {t('sending')}
    </p>
  );
};

export const QueuedNote: React.FC = () => {
  const t = useMessages('chats');

  return (
    <p className={`${NOTE} text-muted-foreground`}>
      <ClockIcon aria-hidden className='mt-0.75 size-3.5 shrink-0' />
      {t('queued')}
    </p>
  );
};

/** For a message the agent did not get or may not have got. */
export const LostNote: React.FC<Props> = (props) => {
  const { delivery, isDisabled, onResend } = props;
  const t = useMessages('chats');

  const isUnknown = delivery === MessageDelivery.Unknown;

  return (
    <div className='flex max-w-chat-bubble flex-col self-end items-end gap-1'>
      <p
        className={`${NOTE} max-w-full ${isUnknown ? 'text-warning-text' : 'text-destructive'}`}
      >
        <TriangleAlertIcon aria-hidden className='mt-0.75 size-3.5 shrink-0' />
        {t(isUnknown ? 'deliveryUnknown' : 'undelivered')}
      </p>
      {isUnknown && (
        <p className='max-w-100 px-3 text-right text-[13px]/5 text-muted-foreground'>
          {t('deliveryUnknownWarning')}
        </p>
      )}
      <Button
        variant='secondary'
        size='sm'
        className='mt-1 rounded-full px-3'
        disabled={isDisabled}
        onClick={onResend}
      >
        {t('sendAgain')}
      </Button>
    </div>
  );
};
