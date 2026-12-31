import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  IdentityErrorCode,
  IdentityLimits,
  type SignInDto,
  type signInSchema,
  type SignUpDto,
  type signUpSchema,
} from '@murr/contracts/server/identity';
import { Button } from '@murr/ui/primitives/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@murr/ui/primitives/field';
import { Input } from '@murr/ui/primitives/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@murr/ui/primitives/input-group';
import { Spinner } from '@murr/ui/primitives/spinner';

import { setApiError, useErrorText } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';

export type CredentialsFormState = {
  email: string;
  onEmailChange: (email: string) => void;
  onPasswordActiveChange: (active: boolean) => void;
};

type Props = CredentialsFormState & {
  schema: typeof signInSchema | typeof signUpSchema;
  passwordAutoComplete: 'current-password' | 'new-password';
  passwordHint?: string;
  submitLabel: string;
  onManualInput?: () => void;
  onSubmit: (credentials: Credentials) => Promise<unknown>;
};

type Credentials = SignInDto | SignUpDto;

const ElementId = {
  Email: 'email',
  EmailError: 'email-error',
  Password: 'password',
  PasswordMessage: 'password-message',
} as const;

// Browser autofill and password managers also fire input events.
const isManualInput = (event: Event) =>
  event.isTrusted &&
  event instanceof InputEvent &&
  !!event.inputType &&
  event.inputType !== 'insertReplacementText';

export const CredentialsForm: React.FC<Props> = (props) => {
  const {
    schema,
    passwordAutoComplete,
    passwordHint,
    submitLabel,
    onManualInput,
    onSubmit,
    email,
    onEmailChange,
    onPasswordActiveChange,
  } = props;
  const t = useMessages('credentialsForm');
  const errorText = useErrorText();
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email, password: '' },
  });

  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const passwordActive = visible || focused;
  useEffect(() => {
    onPasswordActiveChange(passwordActive);
    return () => onPasswordActiveChange(false);
  }, [passwordActive, onPasswordActiveChange]);

  const submit = async (credentials: Credentials) => {
    try {
      await onSubmit(credentials);
    } catch (error) {
      setApiError({ getValues, setError }, error, {
        [IdentityErrorCode.EmailAlreadyTaken]: 'email',
      });
    }
  };

  return (
    <form
      className='mt-8 flex flex-col gap-3'
      noValidate
      onChange={(event) => {
        if (isManualInput(event.nativeEvent)) onManualInput?.();
      }}
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <Field data-invalid={!!errors.email}>
        <FieldLabel
          htmlFor={ElementId.Email}
          className='leading-5 text-description'
        >
          {t('email')}
        </FieldLabel>
        <Input
          className='murr-control h-13'
          placeholder='you@example.com'
          spellCheck={false}
          maxLength={IdentityLimits.emailMaxLength}
          autoFocus={window.matchMedia('(pointer: fine)').matches}
          type='email'
          id={ElementId.Email}
          {...register('email', {
            onChange: (event) => onEmailChange(event.target.value),
          })}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? ElementId.EmailError : undefined}
          autoComplete='username'
          required
        />
        {errors.email && (
          <FieldError id={ElementId.EmailError}>
            {errorText(errors.email.message)}
          </FieldError>
        )}
      </Field>
      <Field data-invalid={!!errors.password}>
        <FieldLabel
          htmlFor={ElementId.Password}
          className='leading-5 text-description'
        >
          {t('password')}
        </FieldLabel>
        <InputGroup className='murr-control h-13'>
          <InputGroupInput
            className='h-full'
            id={ElementId.Password}
            {...register('password', { onBlur: () => setFocused(false) })}
            aria-invalid={!!errors.password}
            aria-describedby={
              errors.password || passwordHint
                ? ElementId.PasswordMessage
                : undefined
            }
            type={visible ? 'text' : 'password'}
            autoComplete={passwordAutoComplete}
            required
            onFocus={() => setFocused(true)}
          />
          <InputGroupAddon align='inline-end'>
            <InputGroupButton
              size='icon-sm'
              className='size-11 transition-colors'
              aria-label={visible ? t('hidePassword') : t('showPassword')}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        {errors.password ? (
          <FieldError id={ElementId.PasswordMessage}>
            {errorText(errors.password.message)}
          </FieldError>
        ) : (
          passwordHint && (
            <FieldDescription id={ElementId.PasswordMessage}>
              {passwordHint}
            </FieldDescription>
          )
        )}
      </Field>
      {errors.root && <FieldError>{errorText(errors.root.message)}</FieldError>}
      <Button
        type='submit'
        disabled={isSubmitting}
        aria-busy={isSubmitting}
        className='mt-1 h-10 gap-2 self-end rounded-full px-4 text-[15px] transition-colors'
      >
        {submitLabel}
        {isSubmitting ? <Spinner aria-hidden /> : <ArrowRight />}
      </Button>
    </form>
  );
};
