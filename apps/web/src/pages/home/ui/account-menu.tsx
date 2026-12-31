import { LogOutIcon } from 'lucide-react';
import type React from 'react';

import { Avatar, AvatarFallback } from '@murr/ui/primitives/avatar';
import { Button } from '@murr/ui/primitives/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { useMessages } from '../../../shared/i18n';

type Props = {
  email: string;
  onSignOut: () => void;
};

export const AccountMenu: React.FC<Props> = (props) => {
  const { email, onSignOut } = props;
  const t = useMessages('homePage');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='ghost'
            size='icon'
            className='size-11 rounded-full transition-colors'
            aria-label={t('account')}
          />
        }
      >
        <Avatar>
          <AvatarFallback className='uppercase'>{email[0]}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto max-w-72'>
        <DropdownMenuGroup>
          <DropdownMenuLabel className='truncate'>{email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onSignOut}>
            <LogOutIcon />
            {t('signOut')}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
