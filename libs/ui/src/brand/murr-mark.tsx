import type React from 'react';

import mark from './logo/mark.svg';

type Props = Omit<React.ComponentProps<'img'>, 'src' | 'alt'>;

export const MurrMark: React.FC<Props> = (props) => {
  const { className = '', ...rest } = props;

  return (
    <img
      src={mark}
      alt=''
      className={`brightness-50 dark:brightness-100 ${className}`}
      {...rest}
    />
  );
};
