import type React from 'react';

import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemTitle,
} from '@murr/ui/primitives/item';

type Props = {
  title: string;
  description: string;
  error?: string;
  children?: React.ReactNode;
};

export const SettingRow: React.FC<Props> = (props) => {
  const { title, description, error, children } = props;

  return (
    <Item role='listitem'>
      <ItemContent>
        <ItemTitle className='select-none'>{title}</ItemTitle>
        <ItemDescription>{description}</ItemDescription>
      </ItemContent>
      {children && <ItemActions>{children}</ItemActions>}
      {error && (
        <ItemFooter role='alert' className='text-destructive'>
          {error}
        </ItemFooter>
      )}
    </Item>
  );
};
