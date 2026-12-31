import type React from 'react';
import { useTranslation } from 'react-i18next';

import type { Locale } from '../../../../shared/i18n';
import { languageNames } from '../../model/language-names';
import type { useLanguageWheel } from '../../model/use-language-wheel';

import { LanguageWheelControls } from './language-wheel-controls';
import { LanguageWheelItem } from './language-wheel-item';

type Props = ReturnType<typeof useLanguageWheel>['wheelProps'] & {
  locale: Locale;
};

export const LanguageWheel: React.FC<Props> = (props) => {
  const { groupProps, items, active, onMove, locale } = props;
  const { t } = useTranslation('languagePicker', { lng: locale });

  return (
    <div className='relative mb-2 flex w-full items-center justify-center px-10'>
      <div
        className='relative grid h-[220px] w-full touch-pan-x grid-rows-5 overflow-clip'
        {...groupProps}
        role='radiogroup'
        aria-label={t('language')}
      >
        <div className='row-start-3 rounded-control bg-control' />
        {items.map(({ key, value, offset }) => (
          <LanguageWheelItem
            key={key}
            ref={offset === 0 ? active : null}
            value={value}
            offset={offset}
            label={value === 'system' ? t('system') : languageNames[value]}
            onSelect={() => onMove(offset)}
          />
        ))}
      </div>
      <LanguageWheelControls
        previousLabel={t('previous')}
        nextLabel={t('next')}
        onMove={onMove}
      />
    </div>
  );
};
