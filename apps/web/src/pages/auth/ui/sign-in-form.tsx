import type React from 'react';
import { useEffect, useRef, useState } from 'react';

import {
  IdentityErrorCode,
  signInSchema,
} from '@murr/contracts/server/identity';
import { Notice } from '@murr/ui/components/notice';

import { disownedDevice, endedSession } from '../../../features/new-device';
import { track } from '../../../shared/analytics';
import { apiErrorOf } from '../../../shared/api';
import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { useGetAccountQuery } from '../../../shared/session';
import { useSignInMutation } from '../api/auth-api';

import { CredentialsForm, type CredentialsFormState } from './credentials-form';

export const SignInForm: React.FC<CredentialsFormState> = (props) => {
  const started = useRef(false);
  const t = useMessages('signInForm');
  const [signIn] = useSignInMutation();
  const { error } = useGetAccountQuery();
  const isSessionEnded =
    apiErrorOf(error)?.code === IdentityErrorCode.SessionEnded;
  const [isDeviceDisowned] = useState(disownedDevice.isRemembered);

  useEffect(() => {
    void track('sign_in_form_shown', Routes.SignIn);
  }, []);

  const trackStart = async () => {
    if (started.current) return;
    started.current = true;
    await track('sign_in_started', Routes.SignIn);
  };

  return (
    <CredentialsForm
      {...props}
      schema={signInSchema}
      passwordAutoComplete='current-password'
      submitLabel={t('submit')}
      notice={
        (isDeviceDisowned || isSessionEnded) && (
          <Notice className='border-transparent bg-accent! *:[svg]:mt-px *:[svg]:self-start'>
            {t(isDeviceDisowned ? 'deviceDisowned' : 'sessionEnded')}
          </Notice>
        )
      }
      onManualInput={() => void trackStart()}
      onSubmit={async (credentials) => {
        // An autofilled form may be submitted without typing. Send the start
        // first so the funnel keeps its order.
        void trackStart().then(() => track('sign_in_submitted', Routes.SignIn));
        await signIn(credentials).unwrap();
        if (isSessionEnded) endedSession.remember();
      }}
    />
  );
};
