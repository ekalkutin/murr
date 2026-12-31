import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import type React from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@murr/ui/primitives/field';
import { Input } from '@murr/ui/primitives/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@murr/ui/primitives/input-group';

import {
  emailMaxLength,
  loginFormSchema,
  type LoginFormValues,
} from '../model/login-form.schema';

import { SubmitButton } from './submit-button';

type Props = {
  onSubmit?: (values: LoginFormValues) => Promise<void>;
  visible: boolean;
  onVisibilityChange: (visible: boolean) => void;
  onFocusChange: (focused: boolean) => void;
};

export const LoginForm: React.FC<Props> = (props) => {
  const { onSubmit, visible, onVisibilityChange, onFocusChange } = props;
  const { t } = useTranslation('loginForm');
  const {
    register,
    handleSubmit,
    formState: { errors, isValid, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginFormSchema),
    mode: 'onTouched',
  });

  return (
    <form
      className='mt-8'
      noValidate
      onSubmit={handleSubmit((values) => onSubmit?.(values))}
    >
      <FieldGroup className='gap-3'>
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor='email' className='leading-5 text-description'>
            {t('email')}
          </FieldLabel>
          <Input
            className='murr-control h-13'
            placeholder='you@example.com'
            inputMode='email'
            autoCapitalize='none'
            autoCorrect='off'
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
                className='size-11 cursor-pointer transition-colors'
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
      </FieldGroup>
      <SubmitButton disabled={!isValid} pending={isSubmitting}>
        {t('submit')}
      </SubmitButton>
    </form>
  );
};
