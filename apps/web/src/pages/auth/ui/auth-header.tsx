import { GlobeIcon } from 'lucide-react';
import type React from 'react';

import { MurrLogo } from '@murr/ui/brand';
import { Button } from '@murr/ui/primitives/button';

import { UpdateSettings } from '../../../features/app-update';
import { ThemeSwitch } from '../../../features/theme-switch';
import { useLanguage, useMessages } from '../../../shared/i18n';
import { languageNames } from '../model/language-names';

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
          className='h-8 px-3 text-[15px] text-muted-foreground transition-colors pointer-coarse:h-11'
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
