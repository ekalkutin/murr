import { ShieldAlertIcon } from 'lucide-react';
import React, { useState } from 'react';

import { PermissionMode } from '@murr/contracts/server/agents';
import { RuntimeKind } from '@murr/contracts/server/machines';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@murr/ui/primitives/alert-dialog';
import { Button } from '@murr/ui/primitives/button';
import { Field, FieldDescription } from '@murr/ui/primitives/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@murr/ui/primitives/select';

import { useMessages } from '../../../shared/i18n';

type Props = {
  ref?: React.Ref<HTMLButtonElement>;
  value: PermissionMode;
  onChange: (mode: PermissionMode) => void;
  /** The mode of an agent that may be working right now. */
  savedMode?: PermissionMode;
  savedRuntime?: RuntimeKind;
};

const NOTE_ID = 'agent-access-note';

const NAMES = {
  [PermissionMode.Ask]: 'accessAsk',
  [PermissionMode.Auto]: 'accessAuto',
} as const satisfies Record<PermissionMode, string>;

const NOTES = {
  [PermissionMode.Ask]: 'accessAskNote',
  [PermissionMode.Auto]: 'accessAutoNote',
} as const satisfies Record<PermissionMode, string>;

const CHANGE_NOTES = {
  [PermissionMode.Ask]: 'accessAskChanged',
  [PermissionMode.Auto]: 'accessAutoChanged',
} as const satisfies Record<PermissionMode, string>;

export const AccessField: React.FC<Props> = (props) => {
  const { ref, value, onChange, savedMode, savedRuntime } = props;
  const t = useMessages('agentForm');
  const [isConfirming, setIsConfirming] = useState(false);

  const isChanged = !!savedMode && savedMode !== value;
  // Only Codex has to be started again to ask.
  const stopsWork =
    isChanged &&
    value === PermissionMode.Ask &&
    savedRuntime === RuntimeKind.Codex;

  const choose = (mode: PermissionMode) => {
    if (mode === PermissionMode.Auto && value !== mode) setIsConfirming(true);
    else onChange(mode);
  };
  const confirm = () => {
    onChange(PermissionMode.Auto);
    setIsConfirming(false);
  };

  return (
    <Field>
      <Select value={value} onValueChange={(mode) => mode && choose(mode)}>
        <SelectTrigger
          ref={ref}
          aria-label={t('access')}
          aria-describedby={NOTE_ID}
          className='murr-field w-full gap-2 data-[size=default]:h-11'
        >
          <span className='text-[13px] text-description'>{t('access')}</span>
          <SelectValue className='min-w-0 justify-end'>
            <span className='truncate'>{t(NAMES[value])}</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {Object.values(PermissionMode).map((mode) => (
            <SelectItem key={mode} value={mode}>
              {t(NAMES[mode])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldDescription id={NOTE_ID}>
        {t(NOTES[value])}
        {isChanged && ` ${t(CHANGE_NOTES[value])}`}
        {stopsWork && ` ${t('codexStops')}`}
      </FieldDescription>
      <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <ShieldAlertIcon className='size-5' />
            </AlertDialogMedia>
            <AlertDialogTitle>{t('accessAutoTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('accessAutoWarning')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant='ghost' size='lg'>
              {t('cancel')}
            </AlertDialogCancel>
            <Button size='lg' onClick={confirm}>
              {t('accessAutoConfirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Field>
  );
};
