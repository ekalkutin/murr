import type React from 'react';

type Props = {
  email: string;
};

export const AccountTile: React.FC<Props> = (props) => {
  const { email } = props;

  return (
    <span
      aria-hidden
      className='grid size-6 shrink-0 place-items-center rounded-sm bg-(--murr-lilac) text-xs font-semibold text-(--murr-ink) uppercase'
    >
      {email[0]}
    </span>
  );
};
