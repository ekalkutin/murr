import type React from 'react';
import { useNavigate } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';

import { NoticeCard } from './notice-card';

type Props = {
  onClose: () => void;
};

export const EndedSessionAdvice: React.FC<Props> = (props) => {
  const { onClose } = props;
  const navigate = useNavigate();
  const t = useMessages('newDevice');

  const openSettings = () => {
    onClose();
    void navigate(Routes.AccountSettings);
  };

  return (
    <NoticeCard title={t('endedTitle')} description={t('endedDescription')}>
      <Button size='lg' variant='secondary' onClick={openSettings}>
        {t('openSettings')}
      </Button>
      <Button size='lg' variant='ghost' onClick={onClose}>
        {t('close')}
      </Button>
    </NoticeCard>
  );
};
