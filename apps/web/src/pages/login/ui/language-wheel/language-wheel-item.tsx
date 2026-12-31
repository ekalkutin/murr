import { Monitor } from 'lucide-react';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import type { Preference } from '../../../../shared/i18n';

type Props = {
  ref: React.Ref<HTMLButtonElement>;
  value: Preference;
  offset: number;
  label: string;
  onSelect: () => void;
};

export const LanguageWheelItem: React.FC<Props> = (props) => {
  const { ref, value, offset, label, onSelect } = props;
  const selected = offset === 0;
  const hidden = Math.abs(offset) > 1;

  return (
    <Button
      ref={ref}
      variant='ghost'
      type='button'
      role='radio'
      aria-checked={selected}
      aria-hidden={hidden}
      disabled={hidden}
      tabIndex={selected ? 0 : -1}
      lang={value === 'system' ? undefined : value}
      className='absolute inset-x-0 top-2/5 h-11 w-full cursor-pointer rounded-control border-0 px-0 text-2xl tracking-[-0.03em] font-semibold transition-[transform,opacity] duration-240 ease-wheel motion-reduce:transition-none focus-visible:-outline-offset-2! hover:bg-transparent dark:hover:bg-transparent'
      style={{
        transform: `translateY(${offset * 100}%)`,
        opacity: selected ? 1 : hidden ? 0 : 0.65,
      }}
      onClick={onSelect}
    >
      <span
        className='flex items-center gap-2 transition-transform duration-240 ease-wheel motion-reduce:transition-none'
        style={{ transform: `scale(${selected ? 1 : hidden ? 0.6 : 0.8})` }}
      >
        {value === 'system' ? (
          <>
            <Monitor aria-hidden className='size-5' />
            <span className='text-[0.86em]'>{label}</span>
          </>
        ) : (
          <>
            <span className='text-[0.62em]'>
              {value === 'en' ? 'US' : 'RU'}
            </span>
            {label}
          </>
        )}
      </span>
    </Button>
  );
};
