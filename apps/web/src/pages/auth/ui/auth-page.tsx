import type React from 'react';
import {
  lazy,
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router';

import { NightScene } from '@murr/ui/brand';

import { trackPageView } from '../../../shared/analytics';
import { Routes } from '../../../shared/config';
import { useLanguage, useMessages } from '../../../shared/i18n';
import { pageTitle } from '../../../shared/lib';
import { AuthMode } from '../model/auth-mode';

import { AuthHeader } from './auth-header';
import { LanguagePicker } from './language-picker';

const SignInForm = lazy(async () => ({
  default: (await import('./sign-in-form')).SignInForm,
}));
const SignUpForm = lazy(async () => ({
  default: (await import('./sign-up-form')).SignUpForm,
}));

const forms = {
  [AuthMode.SignIn]: {
    Form: SignInForm,
    namespace: 'signInForm',
    switchTo: Routes.SignUp,
  },
  [AuthMode.SignUp]: {
    Form: SignUpForm,
    namespace: 'signUpForm',
    switchTo: Routes.SignIn,
  },
} as const satisfies Record<AuthMode, object>;

type Props = {
  mode: AuthMode;
};

export const AuthPage: React.FC<Props> = (props) => {
  const { mode } = props;
  const { Form, namespace, switchTo } = forms[mode];
  const { preference, locale, loadMessages } = useLanguage();
  // Start every request before the first one suspends.
  const panelNamespaces = preference
    ? (['credentialsForm', 'errors'] as const)
    : (['languagePicker'] as const);
  for (const name of ['authPage', namespace, ...panelNamespaces] as const)
    void loadMessages(name, locale);
  const t = useMessages('authPage');
  const form = useMessages(namespace);
  useEffect(() => {
    if (mode === AuthMode.SignIn) void trackPageView(Routes.SignIn);
  }, [mode]);

  const [editing, setEditing] = useState(false);
  const choosing = !preference || editing;
  const languageButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    if (!choosing && wasEditing.current)
      languageButton.current?.focus({ preventScroll: true });
    wasEditing.current = editing;
  }, [choosing, editing]);
  const [email, setEmail] = useState('');
  const [passwordActive, setPasswordActive] = useState(false);

  return (
    <main className='grid h-svh grid-rows-[min(32svh,70vw)_1fr] font-reading tracking-[0.01rem] split:h-dvh split:grid-cols-[minmax(0,1fr)_minmax(420px,49%)] split:grid-rows-1 short:grid-rows-[0_1fr]'>
      <NightScene
        className='isolate after:absolute after:inset-0 after:bg-(--murr-ink)/34 short:invisible'
        label={t('scene')}
        pose={passwordActive ? 'password' : 'idle'}
      />
      {choosing ? (
        <LanguagePicker onClose={() => setEditing(false)} />
      ) : (
        <title>{pageTitle(form('title'))}</title>
      )}
      {preference && (
        <section
          hidden={choosing}
          className='grid min-h-0 min-w-0 animate-in grid-cols-[minmax(0,480px)] grid-rows-[auto_1fr] justify-center px-[clamp(24px,5vw,110px)] py-6 duration-300 fade-in split:overflow-y-auto'
        >
          <AuthHeader
            languageButtonRef={languageButton}
            onLanguageClick={() => startTransition(() => setEditing(true))}
          />
          {/* The ::after spacer lifts the form and shrinks away on short screens. */}
          <div className='flex min-h-0 flex-col justify-center-safe pt-2 pb-6 after:h-19 split:pt-6 split:pb-[min(10svh,86px)] split:after:h-10'>
            <h1 className='text-[clamp(2rem,3.8vw,3.5rem)] leading-[1.07] font-semibold tracking-[-0.04em] wrap-break-word'>
              {form('title')}
            </h1>
            <p className='mt-4 text-[15px] leading-[22px] text-description'>
              {form('description')}
            </p>
            <Form
              email={email}
              onEmailChange={setEmail}
              onPasswordActiveChange={setPasswordActive}
            />
            <p className='mt-6 text-[15px] leading-[22px] text-muted-foreground'>
              {form('switchPrompt')}{' '}
              <Link
                to={switchTo}
                className='rounded-sm font-medium text-foreground underline underline-offset-4'
              >
                {form('switchLink')}
              </Link>
            </p>
          </div>
        </section>
      )}
    </main>
  );
};
