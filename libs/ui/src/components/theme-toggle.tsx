import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react';
import { useTheme } from 'next-themes';
import type React from 'react';

import { Button } from '@murr/ui/primitives/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { Theme } from '../theme';

const THEMES = [
  { value: Theme.Light, icon: SunIcon },
  { value: Theme.Dark, icon: MoonIcon },
  { value: Theme.System, icon: MonitorIcon },
] satisfies { value: Theme; icon: LucideIcon }[];

type Props = {
  labels: Record<Theme | 'theme', string>;
};

export const ThemeToggle: React.FC<Props> = (props) => {
  const { labels } = props;
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='ghost'
            size='icon'
            className='size-11 cursor-pointer rounded-full text-muted-foreground transition-colors'
            aria-label={labels.theme}
          />
        }
      >
        <SunIcon className='dark:hidden' />
        <MoonIcon className='hidden dark:block' />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto'>
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          {THEMES.map(({ value, icon: Icon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon />
              {labels[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
