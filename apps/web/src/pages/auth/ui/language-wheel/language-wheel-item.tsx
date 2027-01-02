import { Monitor } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import { systemLanguage, type Preference } from '../../../../shared/i18n';
import { languageCodes } from '../../model/language-codes';

type Props = {
  ref: React.Ref<HTMLButtonElement>;
  value: Preference;
  offset: number;
  label: string;
  onSelect: () => void;
};

export const LanguageWheelItem: React.FC<Props> = (props) => {
  const { ref, value, offset, label, onSelect } = props;
  const system = value === systemLanguage;
  const selected = offset === 0;
  const hidden = Math.abs(offset) > 1;

  return (
    <Button
      ref={ref}
      variant='ghost'
      role='radio'
      aria-checked={selected}
      aria-hidden={hidden}
      disabled={hidden}
      tabIndex={selected ? 0 : -1}
      lang={system ? undefined : value}
      className='absolute inset-x-0 top-2/5 h-11 w-full text-foreground rounded-control border-0 text-2xl font-semibold tracking-[-0.03em] transition-[transform,opacity] duration-overlay ease-wheel hover:bg-transparent focus-visible:-outline-offset-1! dark:hover:bg-transparent'
      style={{
        transform: `translateY(${offset * 100}%)`,
        opacity: selected ? 1 : hidden ? 0 : 0.65,
      }}
      onClick={onSelect}
    >
      <span
        className={`flex items-center gap-2 transition-transform duration-overlay ease-wheel ${system ? 'text-[0.86em]' : ''}`}
        style={{ transform: `scale(${selected ? 1 : hidden ? 0.6 : 0.8})` }}
      >
        {system ? (
          <Monitor className='size-5' />
        ) : (
          <span className='text-[0.62em]'>{languageCodes[value]}</span>
        )}
        {label}
      </span>
    </Button>
  );
};
