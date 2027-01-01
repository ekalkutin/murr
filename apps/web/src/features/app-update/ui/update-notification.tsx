import type React from 'react';
import { Suspense, useState } from 'react';

import { UpdateStatusKind } from '@murr/platform';
import { Button } from '@murr/ui/primitives/button';
import { Card, CardContent, CardTitle } from '@murr/ui/primitives/card';

import { useMessages } from '../../../shared/i18n';
import { useUpdater } from '../model/use-updater';

type Props = {
  version: string;
  onInstall: () => void;
  onDismiss: () => void;
};

const NotificationCard: React.FC<Props> = (props) => {
  const { version, onInstall, onDismiss } = props;
  const t = useMessages('appUpdate');

  return (
    <Card
      role='status'
      className='fixed right-4 bottom-4 z-40 max-w-[calc(100%-2rem)] animate-in bg-popover shadow-lg duration-300 fade-in slide-in-from-bottom-4'
    >
      <CardContent className='grid gap-4'>
        <CardTitle>{t('ready', { version })}</CardTitle>
        <div className='flex flex-wrap gap-2'>
          <Button size='lg' onClick={onInstall}>
            {t('install')}
          </Button>
          <Button size='lg' variant='ghost' onClick={onDismiss}>
            {t('later')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export const UpdateNotification: React.FC = () => {
  const current = useUpdater();
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (current?.state.status.kind !== UpdateStatusKind.Ready) return null;

  const { version } = current.state.status;
  if (version === dismissed) return null;

  return (
    <Suspense fallback={null}>
      <NotificationCard
        version={version}
        onInstall={() => void current.updater.install()}
        onDismiss={() => setDismissed(version)}
      />
    </Suspense>
  );
};
