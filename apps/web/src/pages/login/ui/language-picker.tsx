import { ArrowRight, X } from 'lucide-react';
import type React from 'react';
import { startTransition, use, useDeferredValue } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@murr/ui/primitives/button';

import { useLanguage, type Preference } from '../../../shared/i18n';
import { useLanguageWheel } from '../model/use-language-wheel';

import { LanguageWheel } from './language-wheel/language-wheel';

type Props = {
  onClose: () => void;
};

export const LanguagePicker: React.FC<Props> = (props) => {
  const { onClose } = props;
  const { preference, system, setLanguage, loadMessages } = useLanguage();
  const confirm = (value: Preference) => {
    startTransition(() => {
      setLanguage(value);
      onClose();
    });
  };
  const wheel = useLanguageWheel({
    initial: preference ?? system,
    onConfirm: confirm,
    onCancel: preference ? onClose : undefined,
  });
  const preview = useDeferredValue(
    wheel.selected === 'system' ? system : wheel.selected,
  );
  use(loadMessages('languagePicker', preview));
  const { t } = useTranslation('languagePicker', { lng: preview });

  return (
    <section className='relative row-start-2 grid min-w-0 place-items-center min-[781px]:col-start-2 min-[781px]:row-start-1 min-[781px]:overflow-y-auto motion-safe:animate-in fade-in duration-240'>
      <title>{t('title') + ' — Murr'}</title>
      <div
        {...wheel.panelProps}
        lang={preview}
        className='flex w-[calc(100%-1rem)] max-w-[408px] min-w-0 flex-col items-center gap-3 py-8'
      >
        {preference && (
          <Button
            variant='ghost'
            size='icon'
            className='absolute top-3 right-3 size-11 transition-colors cursor-pointer rounded-full text-muted-foreground'
            aria-label={t('cancel')}
            onClick={onClose}
          >
            <X />
          </Button>
        )}
        <h1
          ref={wheel.title}
          tabIndex={-1}
          className='outline-none! min-w-0 px-7 text-center text-sm leading-[21px] font-medium text-muted-foreground wrap-break-word'
        >
          {t('title')}
        </h1>
        <LanguageWheel {...wheel.wheelProps} locale={preview} />
        <Button
          className='h-11 w-[calc(100%-5rem)] max-w-72 cursor-pointer gap-2 rounded-full transition-colors text-[15px] font-medium'
          onClick={() => confirm(wheel.selected)}
        >
          {t('continue')} <ArrowRight aria-hidden data-icon='inline-end' />
        </Button>
      </div>
    </section>
  );
};
