import type React from 'react';

type Props = {
  name: string;
};

export const WorkspaceTile: React.FC<Props> = (props) => {
  const { name } = props;

  return (
    <span
      aria-hidden
      className='grid size-6 shrink-0 place-items-center rounded-sm bg-(--murr-lilac) text-xs font-semibold text-(--murr-ink) uppercase'
    >
      {name[0]}
    </span>
  );
};
