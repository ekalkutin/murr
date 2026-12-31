import type React from 'react';

type Props = {
  title: string;
  description: string;
  children?: React.ReactNode;
};

export const SettingRow: React.FC<Props> = (props) => {
  const { title, description, children } = props;

  return (
    <div className='flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-3 py-2.5'>
      <div className='min-w-0'>
        <p className='text-[15px]/5.5'>{title}</p>
        <p className='mt-0.5 text-sm wrap-break-word text-muted-foreground'>
          {description}
        </p>
      </div>
      {children}
    </div>
  );
};
