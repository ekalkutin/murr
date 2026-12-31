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
    <section
      {...wheel.panelProps}
      lang={preview}
      className='relative flex min-w-0 animate-in flex-col items-center justify-center-safe gap-3 px-2 py-8 duration-240 fade-in split:overflow-y-auto'
    >
      <title>{t('title') + ' — Murr'}</title>
      {preference && (
        <Button
          variant='ghost'
          size='icon'
          className='absolute top-3 right-3 size-11 rounded-full text-muted-foreground transition-colors'
          aria-label={t('cancel')}
          onClick={onClose}
        >
          <X />
        </Button>
      )}
      <h1
        ref={wheel.title}
        tabIndex={-1}
        className='px-7 text-center text-sm leading-[21px] font-medium text-muted-foreground wrap-break-word outline-none!'
      >
        {t('title')}
      </h1>
      <LanguageWheel {...wheel.wheelProps} locale={preview} />
      <Button
        className='h-11 w-[calc(100%-5rem)] max-w-72 gap-2 rounded-full text-[15px] transition-colors'
        onClick={() => confirm(wheel.selected)}
      >
        {t('continue')} <ArrowRight data-icon='inline-end' />
      </Button>
    </section>
  );
};
