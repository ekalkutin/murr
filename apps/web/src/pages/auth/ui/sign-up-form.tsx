import type React from 'react';

import {
  IdentityValidation,
  signUpSchema,
} from '@murr/contracts/server/identity';

import { useErrorText } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { useSignUpMutation } from '../api/auth-api';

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
      passwordHint={errorText({ message: IdentityValidation.PasswordTooShort })}
      submitLabel={t('submit')}
      onSubmit={(credentials) => signUp(credentials).unwrap()}
    />
  );
};
