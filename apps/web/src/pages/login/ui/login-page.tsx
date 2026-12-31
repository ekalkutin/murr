import { GlobeIcon } from 'lucide-react';
import type React from 'react';
import {
  lazy,
  startTransition,
  use,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { MurrLogo, NightScene } from '@murr/ui/brand';
import { ThemeToggle } from '@murr/ui/components/theme-toggle';
import { Button } from '@murr/ui/primitives/button';

import { useLanguage } from '../../../shared/i18n';
import { languageNames } from '../model/language-names';

import { LanguagePicker } from './language-picker';

const LoginForm = lazy(async () => {
  const { LoginForm } = await import('./login-form');
  return { default: LoginForm };
});

export const LoginPage: React.FC = () => {
  const { preference, locale, loadMessages } = useLanguage();
  const page = loadMessages('loginPage', locale);
  const initialPanel = preference
    ? loadMessages('loginForm', locale)
    : loadMessages('languagePicker', locale);
  use(page);
  use(initialPanel);
  const { t } = useTranslation('loginPage', { lng: locale });
  const { t: form } = useTranslation('loginForm', { lng: locale });
  const [editing, setEditing] = useState(false);
  const choosing = !preference || editing;
  const trigger = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    if (!choosing && wasEditing.current)
      trigger.current?.focus({ preventScroll: true });
    wasEditing.current = editing;
  }, [choosing, editing]);
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const pose = focused || visible ? 'password' : 'idle';

  return (
    <main className='grid h-svh font-reading tracking-[0.01rem] min-[781px]:h-dvh grid-rows-[min(32svh,70vw)_1fr] min-[781px]:grid-cols-[minmax(0,1fr)_minmax(420px,49%)] min-[781px]:grid-rows-1 [@media(max-width:780px)_and_(max-height:660px)]:grid-rows-[0_1fr]'>
      {choosing ? (
        <LanguagePicker onClose={() => setEditing(false)} />
      ) : (
        <title>{form('title') + ' — Murr'}</title>
      )}
      {preference && (
        <section
          hidden={choosing}
          className='hidden:hidden motion-safe:animate-in fade-in duration-300 row-start-2 grid min-h-0 min-w-0 grid-rows-[auto_1fr] px-[clamp(24px,5vw,110px)] py-6 min-[781px]:col-start-2 min-[781px]:row-start-1 min-[781px]:overflow-y-auto'
        >
          <header className='mx-auto flex w-full max-w-[480px] items-center justify-between'>
            <MurrLogo width={90} />
            <div className='flex items-center gap-1'>
              <Button
                ref={trigger}
                variant='ghost'
                className='h-8 cursor-pointer rounded-lg px-3 has-data-[icon=inline-start]:pl-3 text-[15px] text-muted-foreground transition-colors pointer-coarse:h-11'
                aria-label={t('language')}
                onClick={() => startTransition(() => setEditing(true))}
              >
                <GlobeIcon aria-hidden data-icon='inline-start' />
                {languageNames[locale]}
              </Button>
              <ThemeToggle
                labels={{
                  theme: t('theme'),
                  light: t('light'),
                  dark: t('dark'),
                  system: t('system'),
                }}
              />
            </div>
          </header>
          <div className='mx-auto flex w-full max-w-[480px] flex-col min-h-0 justify-center-safe pt-2 pb-6 after:h-19 min-[781px]:pt-6 min-[781px]:pb-[min(10svh,86px)] min-[781px]:after:h-10'>
            <h1 className='min-w-0 text-[clamp(2rem,3.8vw,3.5rem)] leading-[1.07] font-semibold tracking-[-0.04em] wrap-break-word'>
              {form('title')}
            </h1>
            <p className='mt-4 text-[15px] leading-[22px] text-description'>
              {form('description')}
            </p>
            <LoginForm
              visible={visible}
              onVisibilityChange={setVisible}
              onFocusChange={setFocused}
            />
          </div>
        </section>
      )}
      <NightScene
        className='col-start-1 row-start-1 isolate after:pointer-events-none after:absolute after:inset-0 after:bg-(--murr-ink) after:opacity-[0.34] [@media(max-width:780px)_and_(max-height:660px)]:invisible'
        label={t('scene')}
        pose={pose}
      />
    </main>
  );
};
