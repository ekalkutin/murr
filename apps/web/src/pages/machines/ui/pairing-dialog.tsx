import type React from 'react';

import { MachineStatus } from '@murr/contracts/server/machines';
import { Button } from '@murr/ui/primitives/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@murr/ui/primitives/dialog';
import { Spinner } from '@murr/ui/primitives/spinner';

import { useMessages } from '../../../shared/i18n';
import { pairCommand } from '../lib/pair-command';
import type { Pairing } from '../model/use-pairing';

import { CommandBlock } from './command-block';

const START_COMMAND = 'murr start';

type Props = {
  pairing: Pairing;
};

const CodeStep: React.FC<Props> = (props) => {
  const { code, isError, isExpired, requestCode } = props.pairing;
  const t = useMessages('machinesPage');

  if (isError || isExpired)
    return (
      <div className='flex flex-col items-start gap-3'>
        <p role='alert'>{t(isError ? 'codeFailed' : 'codeExpired')}</p>
        <Button variant='secondary' onClick={requestCode}>
          {t('newCode')}
        </Button>
      </div>
    );

  if (!code) return <Spinner className='mx-auto my-3' />;

  return (
    <>
      <CommandBlock command={pairCommand(code)} />
      <p
        role='status'
        className='flex items-center gap-2 text-muted-foreground'
      >
        <Spinner role='presentation' aria-hidden />
        {t('waiting')}
      </p>
    </>
  );
};

export const PairingDialog: React.FC<Props> = (props) => {
  const { pairing } = props;
  const { isOpen, pairedMachine, setIsOpen } = pairing;
  const t = useMessages('machinesPage');
  const isOnline = pairedMachine?.status === MachineStatus.Online;

  const description = () => {
    if (!pairedMachine) return t('pairDescription');
    return isOnline ? t('pairedOnline') : t('pairedOffline');
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>
            {pairedMachine
              ? t('pairedTitle', { name: pairedMachine.name })
              : t('add')}
          </DialogTitle>
          <DialogDescription>{description()}</DialogDescription>
        </DialogHeader>
        {!pairedMachine && <CodeStep pairing={pairing} />}
        {pairedMachine && !isOnline && <CommandBlock command={START_COMMAND} />}
        <DialogFooter>
          <DialogClose
            render={
              <Button size='lg' variant={pairedMachine ? 'default' : 'ghost'} />
            }
          >
            {t(pairedMachine ? 'done' : 'cancel')}
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
