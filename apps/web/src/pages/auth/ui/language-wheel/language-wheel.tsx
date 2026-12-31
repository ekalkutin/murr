import { ChevronDown, ChevronUp } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import {
  systemLanguage,
  useMessages,
  type Locale,
} from '../../../../shared/i18n';
import { languageNames } from '../../model/language-names';
import type { useLanguageWheel } from '../../model/use-language-wheel';

import { LanguageWheelItem } from './language-wheel-item';

type Props = ReturnType<typeof useLanguageWheel>['wheelProps'] & {
  locale: Locale;
};

export const LanguageWheel: React.FC<Props> = (props) => {
  const { groupProps, items, active, onMove, locale } = props;
  const t = useMessages('languagePicker', locale);

  return (
    <div className='relative mb-2 flex w-full max-w-[408px] items-center px-10'>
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
            label={
              value === systemLanguage ? t('system') : languageNames[value]
            }
            onSelect={() => onMove(offset)}
          />
        ))}
      </div>
      <div className='absolute right-0 flex flex-col gap-1 text-muted-foreground pointer-coarse:-right-1.5 pointer-coarse:gap-0'>
        {[
          { label: t('previous'), step: -1, Icon: ChevronUp },
          { label: t('next'), step: 1, Icon: ChevronDown },
        ].map(({ label, step, Icon }) => (
          <Button
            key={step}
            variant='ghost'
            size='icon'
            className='transition-colors pointer-coarse:size-11'
            aria-label={label}
            onClick={() => onMove(step)}
          >
            <Icon className='size-5' />
          </Button>
        ))}
      </div>
    </div>
  );
};
