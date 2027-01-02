import React, { Suspense, useEffect, useState } from 'react';

import type { NewDeviceDto } from '@murr/contracts/server/identity';
import { Button } from '@murr/ui/primitives/button';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatMoment } from '../../../shared/lib';
import {
  useConfirmNewDeviceMutation,
  useGetNewDevicesQuery,
} from '../api/new-devices-api';
import { disownedDevice, endedSession } from '../model/sign-out-reasons';

import { DisownDialog } from './disown-dialog';
import { EndedSessionAdvice } from './ended-session-advice';
import { NoticeCard } from './notice-card';

const POLLING_INTERVAL_MS = 60_000;

type QuestionProps = {
  device: NewDeviceDto;
};

const Question: React.FC<QuestionProps> = (props) => {
  const { device } = props;
  const { sessionId, browser, system, signedInAt } = device;
  const [confirm, { isLoading }] = useConfirmNewDeviceMutation();
  const [isDisowning, setIsDisowning] = useState(false);
  const { locale } = useLanguage();
  const t = useMessages('newDevice');

  const name =
    [browser, system].filter(Boolean).join(', ') || t('unknownDevice');

  return (
    <React.Fragment>
      <NoticeCard
        title={t('title')}
        description={`${name} · ${formatMoment(signedInAt, locale)}`}
      >
        <Button
          size='lg'
          variant='secondary'
          disabled={isLoading}
          onClick={() => void confirm(sessionId)}
        >
          {t('mine')}
        </Button>
        <Button
          size='lg'
          variant='destructive'
          onClick={() => setIsDisowning(true)}
        >
          {t('notMine')}
        </Button>
      </NoticeCard>
      <DisownDialog
        sessionId={sessionId}
        isOpen={isDisowning}
        setIsOpen={setIsDisowning}
      />
    </React.Fragment>
  );
};

/** Asks about the devices this one has not answered about, one at a time. */
export const NewDeviceNotice: React.FC = () => {
  const [wasEnded, setWasEnded] = useState(endedSession.isRemembered);
  const { data: [device] = [] } = useGetNewDevicesQuery(undefined, {
    pollingInterval: POLLING_INTERVAL_MS,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
  });

  // Signed in again, so the reason is out of date.
  useEffect(() => disownedDevice.forget(), []);

  const forgetEnded = () => {
    endedSession.forget();
    setWasEnded(false);
  };

  return (
    <Suspense fallback={null}>
      {device ? (
        <Question key={device.sessionId} device={device} />
      ) : (
        wasEnded && <EndedSessionAdvice onClose={forgetEnded} />
      )}
    </Suspense>
  );
};
