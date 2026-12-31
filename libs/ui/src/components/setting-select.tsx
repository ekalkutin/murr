import { ChevronsUpDownIcon } from 'lucide-react';
import type React from 'react';

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@murr/ui/primitives/select';

type Props<Value extends string> = {
  label: string;
  options: Record<Value, string>;
  value: NoInfer<Value>;
  onValueChange: (value: Value) => void;
};

export const SettingSelect = <Value extends string>(
  props: Props<Value>,
): React.ReactElement => {
  const { label, options, value, onValueChange } = props;
  const values = Object.keys(options) as Value[];

  return (
    <Select
      items={options}
      value={value}
      onValueChange={(next) => next && onValueChange(next)}
    >
      <SelectTrigger
        aria-label={label}
        className='min-w-42 rounded-md text-[13px] [&>svg:last-child]:hidden border-border bg-control hover:bg-muted dark:bg-control dark:hover:bg-muted pointer-coarse:data-[size=default]:h-11'
      >
        <SelectValue />
        <ChevronsUpDownIcon aria-hidden className='text-muted-foreground' />
      </SelectTrigger>
      <SelectContent align='end' alignItemWithTrigger={false}>
        <SelectGroup>
          {values.map((option) => (
            <SelectItem
              key={option}
              value={option}
              className='min-h-7 text-[13px]'
            >
              {options[option]}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
};
