import { ExternalLinkIcon } from 'lucide-react';
import React, { useId, useState } from 'react';

import { Button } from '@murr/ui/primitives/button';
import { Input } from '@murr/ui/primitives/input';

import { useMessages } from '../../../shared/i18n';

type Props = {
  url: string;
  isOnline: boolean;
  onFinish: (address: string) => Promise<void>;
  onCancel: () => void;
};

/** The sign-in returns to the machine, which only a browser on it can reach. */
export const McpSignInPage: React.FC<Props> = (props) => {
  const { url, isOnline, onFinish, onCancel } = props;
  const t = useMessages('agentMcp');
  const hintId = useId();
  const [address, setAddress] = useState('');
  const [isPending, setIsPending] = useState(false);

  const finish = async () => {
    setIsPending(true);
    await onFinish(address);
    setIsPending(false);
  };

  return (
    <ol className='flex list-inside list-decimal flex-col gap-4 text-[13px]/5 text-description'>
      <li>
        {t('pageAllow')}
        <Button
          size='sm'
          className='mt-2 flex w-fit'
          nativeButton={false}
          render={<a href={url} target='_blank' rel='noreferrer' />}
        >
          {t('openPage')}
          <ExternalLinkIcon data-icon='inline-end' />
        </Button>
      </li>
      <li>
        <span id={hintId}>{t('pagePaste')}</span>
        <form
          className='mt-2 flex flex-col gap-2'
          onSubmit={(event) => {
            event.preventDefault();
            void finish();
          }}
        >
          <Input
            className='murr-field h-9 font-mono pointer-coarse:h-11'
            inputMode='url'
            autoCapitalize='none'
            autoComplete='off'
            spellCheck={false}
            placeholder='http://127.0.0.1:28418/…'
            aria-label={t('pageAddress')}
            aria-describedby={hintId}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          <div className='flex flex-wrap gap-2'>
            <Button
              type='submit'
              variant='secondary'
              size='sm'
              disabled={!isOnline || isPending || !address.trim()}
            >
              {t(isPending ? 'finishing' : 'finish')}
            </Button>
            <Button variant='ghost' size='sm' onClick={onCancel}>
              {t('cancel')}
            </Button>
          </div>
        </form>
      </li>
    </ol>
  );
};
