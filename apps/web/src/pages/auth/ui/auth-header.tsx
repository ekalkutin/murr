import { GlobeIcon } from 'lucide-react';
import type React from 'react';

import { MurrLogo } from '@murr/ui/brand';
import { Button } from '@murr/ui/primitives/button';

import { UpdateSettings } from '../../../features/app-update';
import { languageNames, useLanguage, useMessages } from '../../../shared/i18n';

import { ThemeSwitch } from './theme-switch';

type Props = {
  languageButtonRef: React.Ref<HTMLButtonElement>;
  onLanguageClick: () => void;
};

export const AuthHeader: React.FC<Props> = (props) => {
  const { languageButtonRef, onLanguageClick } = props;
  const { locale } = useLanguage();
  const t = useMessages('authPage');

  return (
    <header className='flex items-center justify-between'>
      <MurrLogo width={90} />
      <div className='flex items-center gap-1'>
        <Button
          ref={languageButtonRef}
          variant='ghost'
          aria-label={t('language')}
          onClick={onLanguageClick}
        >
          <GlobeIcon />
          {languageNames[locale]}
        </Button>
        <UpdateSettings />
        <ThemeSwitch />
      </div>
    </header>
  );
};
