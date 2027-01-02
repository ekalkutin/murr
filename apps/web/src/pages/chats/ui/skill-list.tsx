import { PlusIcon } from 'lucide-react';
import type React from 'react';

import type { InstalledSkillDto } from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

import { SplitViewRow } from './split-view-row';

type Props = {
  skills: InstalledSkillDto[];
  openName: string | null;
  isOnline: boolean;
  onOpen: (name: string) => void;
  onAdd: () => void;
};

export const SkillList: React.FC<Props> = (props) => {
  const { skills, openName, isOnline, onOpen, onAdd } = props;
  const t = useMessages('agentSkills');

  return (
    <nav aria-label={t('list')} className='flex h-full flex-col'>
      <div className='min-h-0 flex-1 overflow-y-auto p-1'>
        <h2 className='flex h-7 items-center px-2 text-[13px] font-medium text-muted-foreground'>
          {t('list')}
        </h2>
        <ul className='flex flex-col gap-0.5'>
          {skills.map(({ name }) => (
            <li key={name}>
              <SplitViewRow
                title={name}
                isOpen={name === openName}
                onOpen={() => onOpen(name)}
              />
            </li>
          ))}
        </ul>
        <p className='px-2 pt-3 pb-2 text-[13px]/4.5 text-muted-foreground'>
          {t('ownSkillsNote')}
        </p>
      </div>
      <footer className='flex h-12 shrink-0 items-center border-t border-input px-px pointer-coarse:h-14'>
        <Button variant='ghost' size='sm' disabled={!isOnline} onClick={onAdd}>
          <PlusIcon />
          {t('add')}
        </Button>
      </footer>
    </nav>
  );
};
