import React, { Suspense, useState } from 'react';

import type { NewDeviceDto } from '@murr/contracts/server/identity';
import { Button } from '@murr/ui/primitives/button';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatMoment } from '../../../shared/lib';
import {
  useConfirmNewDeviceMutation,
  useGetNewDevicesQuery,
} from '../api/new-devices-api';
import { endedSession } from '../model/ended-session';

import { DisownDialog } from './disown-dialog';
import { EndedSessionAdvice } from './ended-session-advice';
import { NoticeCard } from './notice-card';

const POLLING_INTERVAL_MS = 60_000;

type QuestionProps = {
  device: NewDeviceDto;
  onDisowned: () => void;
};

const Question: React.FC<QuestionProps> = (props) => {
  const { device, onDisowned } = props;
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
        onDone={onDisowned}
      />
    </React.Fragment>
  );
};

type DoneProps = {
  onClose: () => void;
};

const Done: React.FC<DoneProps> = (props) => {
  const { onClose } = props;
  const t = useMessages('newDevice');

  return (
    <NoticeCard title={t('doneTitle')} description={t('doneDescription')}>
      <Button size='lg' variant='secondary' onClick={onClose}>
        {t('close')}
      </Button>
    </NoticeCard>
  );
};

/** Asks about the devices that signed in after this one, one at a time. */
export const NewDeviceNotice: React.FC = () => {
  const [isDone, setIsDone] = useState(false);
  const [wasEnded, setWasEnded] = useState(endedSession.isRemembered);
  const { data: [device] = [] } = useGetNewDevicesQuery(undefined, {
    pollingInterval: POLLING_INTERVAL_MS,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
  });

  const forgetEnded = () => {
    endedSession.forget();
    setWasEnded(false);
  };

  return (
    <Suspense fallback={null}>
      {isDone ? (
        <Done onClose={() => setIsDone(false)} />
      ) : device ? (
        <Question
          key={device.sessionId}
          device={device}
          onDisowned={() => {
            forgetEnded();
            setIsDone(true);
          }}
        />
      ) : (
        wasEnded && <EndedSessionAdvice onClose={forgetEnded} />
      )}
    </Suspense>
  );
};
