import type React from 'react';

import {
  IdentityValidation,
  signUpSchema,
} from '@murr/contracts/server/identity';

import { useMessages } from '../../../shared/i18n';
import { useSignUpMutation } from '../api/auth-api';
import { useErrorText } from '../model/use-error-text';

import { CredentialsForm, type CredentialsFormState } from './credentials-form';

export const SignUpForm: React.FC<CredentialsFormState> = (props) => {
  const t = useMessages('signUpForm');
  const [signUp] = useSignUpMutation();
  const errorText = useErrorText();

  return (
    <CredentialsForm
      {...props}
      schema={signUpSchema}
      passwordAutoComplete='new-password'
      passwordHint={errorText(IdentityValidation.PasswordTooShort)}
      submitLabel={t('submit')}
      onSubmit={(credentials) => signUp(credentials).unwrap()}
    />
  );
};
