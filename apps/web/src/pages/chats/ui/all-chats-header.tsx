import type React from 'react';

import { useMessages } from '../../../shared/i18n';
import { PageHeader } from '../../../shared/ui';

type Props = {
  actions?: React.ReactNode;
};

export const AllChatsHeader: React.FC<Props> = (props) => {
  const { actions } = props;
  const t = useMessages('chats');

  return (
    <PageHeader className='z-1 md:col-start-1 md:pl-73.5'>
      <h1 className='truncate text-sm font-medium'>{t('allChats')}</h1>
      {actions}
    </PageHeader>
  );
};
