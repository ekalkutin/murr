import { GlobeIcon } from 'lucide-react';
import type React from 'react';
import {
  lazy,
  startTransition,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { MurrLogo, NightScene } from '@murr/ui/brand';
import { ThemeToggle } from '@murr/ui/components/theme-toggle';
import { Button } from '@murr/ui/primitives/button';

import { UpdateSettings } from '../../../features/app-update';
import { useLanguage } from '../../../shared/i18n';
import { trackLogin } from '../../../shared/lib/analytics';
import { languageNames } from '../model/language-names';

import { LanguagePicker } from './language-picker';

const LoginForm = lazy(async () => ({
  default: (await import('./login-form')).LoginForm,
}));

export const LoginPage: React.FC = () => {
  const { preference, locale, loadMessages } = useLanguage();
  const page = loadMessages('loginPage', locale);
  const initialPanel = loadMessages(
    preference ? 'loginForm' : 'languagePicker',
    locale,
  );
  use(page);
  use(initialPanel);
  const { t } = useTranslation('loginPage', { lng: locale });
  const { t: form } = useTranslation('loginForm', { lng: locale });
  useEffect(() => {
    void trackLogin();
  }, []);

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
    <main className='grid h-svh grid-rows-[min(32svh,70vw)_1fr] font-reading tracking-[0.01rem] split:h-dvh split:grid-cols-[minmax(0,1fr)_minmax(420px,49%)] split:grid-rows-1 short:grid-rows-[0_1fr]'>
      <NightScene
        className='isolate after:absolute after:inset-0 after:bg-(--murr-ink)/34 short:invisible'
        label={t('scene')}
        pose={pose}
      />
      {choosing ? (
        <LanguagePicker onClose={() => setEditing(false)} />
      ) : (
        <title>{form('title') + ' — Murr'}</title>
      )}
      {preference && (
        <section
          hidden={choosing}
          className='grid min-h-0 min-w-0 animate-in grid-cols-[minmax(0,480px)] grid-rows-[auto_1fr] justify-center px-[clamp(24px,5vw,110px)] py-6 duration-300 fade-in split:overflow-y-auto'
        >
          <header className='flex items-center justify-between'>
            <MurrLogo width={90} />
            <div className='flex items-center gap-1'>
              <Button
                ref={trigger}
                variant='ghost'
                className='h-8 px-3 text-[15px] text-muted-foreground transition-colors pointer-coarse:h-11'
                aria-label={t('language')}
                onClick={() => startTransition(() => setEditing(true))}
              >
                <GlobeIcon />
                {languageNames[locale]}
              </Button>
              <UpdateSettings />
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
          {/* The ::after spacer lifts the form and shrinks away on short screens. */}
          <div className='flex min-h-0 flex-col justify-center-safe pt-2 pb-6 after:h-19 split:pt-6 split:pb-[min(10svh,86px)] split:after:h-10'>
            <h1 className='text-[clamp(2rem,3.8vw,3.5rem)] leading-[1.07] font-semibold tracking-[-0.04em] wrap-break-word'>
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
    </main>
  );
};
