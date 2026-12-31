import type React from 'react';

import logo from './logo/murr.svg';

type Props = Omit<React.ComponentProps<'img'>, 'src'>;

export const MurrLogo: React.FC<Props> = (props) => {
  const { className = '', ...rest } = props;

  return (
    <img
      src={logo}
      alt='Murr'
      className={`brightness-50 dark:brightness-100 ${className}`}
      {...rest}
    />
  );
};
