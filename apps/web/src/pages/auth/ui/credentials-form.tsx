import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button } from '@murr/ui/primitives/button';
import { Field, FieldError, FieldLabel } from '@murr/ui/primitives/field';
import { Input } from '@murr/ui/primitives/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@murr/ui/primitives/input-group';
import { Spinner } from '@murr/ui/primitives/spinner';

import { trackLogin } from '../../../shared/lib/analytics';
import {
  emailMaxLength,
  loginFormSchema,
  type LoginFormValues,
} from '../model/login-form.schema';

type Props = {
  onSubmit?: (values: LoginFormValues) => Promise<void>;
  visible: boolean;
  onVisibilityChange: (visible: boolean) => void;
  onFocusChange: (focused: boolean) => void;
};

// Browser autofill and password managers also fire input events.
const isManualInput = (event: Event) =>
  event.isTrusted &&
  event instanceof InputEvent &&
  !!event.inputType &&
  event.inputType !== 'insertReplacementText';

export const LoginForm: React.FC<Props> = (props) => {
  const { onSubmit, visible, onVisibilityChange, onFocusChange } = props;
  const started = useRef(false);
  const { t } = useTranslation('loginForm');
  const {
    register,
    handleSubmit,
    formState: { errors, isValid, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginFormSchema),
    mode: 'onTouched',
  });

  useEffect(() => {
    void trackLogin('login_form_shown');
  }, []);

  const trackStart = async () => {
    if (started.current) return;
    started.current = true;
    await trackLogin('login_started');
  };

  return (
    <form
      className='mt-8 flex flex-col gap-3'
      noValidate
      onChange={(event) => {
        if (isManualInput(event.nativeEvent)) void trackStart();
      }}
      onSubmit={(event) =>
        void handleSubmit((values) => {
          // An autofilled form may be submitted without typing. Send the start
          // first so the funnel keeps its order.
          void trackStart().then(() => trackLogin('login_submitted'));
          return onSubmit?.(values);
        })(event)
      }
    >
      <Field data-invalid={!!errors.email}>
        <FieldLabel htmlFor='email' className='leading-5 text-description'>
          {t('email')}
        </FieldLabel>
        <Input
          className='murr-control h-13'
          placeholder='you@example.com'
          spellCheck={false}
          maxLength={emailMaxLength}
          autoFocus={window.matchMedia('(pointer: fine)').matches}
          type='email'
          id='email'
          {...register('email')}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? 'email-error' : undefined}
          autoComplete='username'
          required
        />
        {errors.email && (
          <FieldError id='email-error'>
            {errors.email.type === 'too_small'
              ? t('emailRequired')
              : t('emailInvalid')}
          </FieldError>
        )}
      </Field>
      <Field data-invalid={!!errors.password}>
        <FieldLabel htmlFor='password' className='leading-5 text-description'>
          {t('password')}
        </FieldLabel>
        <InputGroup className='murr-control h-13'>
          <InputGroupInput
            className='h-full'
            id='password'
            {...register('password', { onBlur: () => onFocusChange(false) })}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined}
            type={visible ? 'text' : 'password'}
            autoComplete='current-password'
            required
            onFocus={() => onFocusChange(true)}
          />
          <InputGroupAddon align='inline-end'>
            <InputGroupButton
              size='icon-sm'
              className='size-11 transition-colors'
              aria-label={visible ? t('hidePassword') : t('showPassword')}
              onClick={() => onVisibilityChange(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        {errors.password && (
          <FieldError id='password-error'>{t('passwordRequired')}</FieldError>
        )}
      </Field>
      <Button
        type='submit'
        disabled={!isValid || isSubmitting}
        aria-busy={isSubmitting}
        className='mt-1 h-10 gap-2 self-end rounded-full px-4 text-[15px] transition-colors'
      >
        {t('submit')}
        {isSubmitting ? <Spinner aria-hidden /> : <ArrowRight />}
      </Button>
    </form>
  );
};
