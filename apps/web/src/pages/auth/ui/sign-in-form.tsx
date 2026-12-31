import type React from 'react';
import { useEffect, useRef } from 'react';

import { signInSchema } from '@murr/contracts/server/identity';

import { track } from '../../../shared/analytics';
import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { useSignInMutation } from '../api/auth-api';

import { CredentialsForm, type CredentialsFormState } from './credentials-form';

export const SignInForm: React.FC<CredentialsFormState> = (props) => {
  const started = useRef(false);
  const t = useMessages('signInForm');
  const [signIn] = useSignInMutation();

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
      onManualInput={() => void trackStart()}
      onSubmit={(credentials) => {
        // An autofilled form may be submitted without typing. Send the start
        // first so the funnel keeps its order.
        void trackStart().then(() => track('sign_in_submitted', Routes.SignIn));
        return signIn(credentials).unwrap();
      }}
    />
  );
};
