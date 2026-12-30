import type { ComponentProps } from 'react';

import logo from './logo/murr.svg';

type Props = Omit<ComponentProps<'img'>, 'src'>;

export const MurrLogo = ({ className = '', ...props }: Props) => {
  return (
    <img
      src={logo}
      alt='Murr'
      className={`brightness-50 dark:brightness-100 ${className}`}
      {...props}
    />
  );
};
