import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react';
import { useTheme } from 'next-themes';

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
  { value: Theme.Light, label: 'Светлая', icon: SunIcon },
  { value: Theme.Dark, label: 'Тёмная', icon: MoonIcon },
  { value: Theme.System, label: 'Как в системе', icon: MonitorIcon },
] satisfies { value: Theme; label: string; icon: LucideIcon }[];

export const ThemeToggle = () => {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='ghost'
            size='icon'
            className='size-11 cursor-pointer rounded-full text-muted-foreground transition-colors'
            aria-label='Тема'
          />
        }
      >
        <SunIcon className='dark:hidden' />
        <MoonIcon className='hidden dark:block' />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto'>
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          {THEMES.map(({ value, label, icon: Icon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
