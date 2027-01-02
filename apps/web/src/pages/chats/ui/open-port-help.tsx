import React from 'react';

import { LinkProblem, NoPathReason, type LinkFailure } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@murr/ui/primitives/popover';

import { useMessages } from '../../../shared/i18n';
import { CommandBlock } from '../../../shared/ui';

/** An open port helps here. In a cloud the machine does not know it is public. */
const QUESTIONS: Partial<Record<NoPathReason, 'howToOpenPort' | 'inCloud'>> = {
  [NoPathReason.MachineFirewall]: 'howToOpenPort',
  [NoPathReason.DeviceNatStrict]: 'inCloud',
  [NoPathReason.MachineNatStrict]: 'inCloud',
  [NoPathReason.PacketsBlocked]: 'inCloud',
};

const SUGGESTED_PORT = 41000;

type Props = {
  failure: LinkFailure;
};

export const OpenPortHelp: React.FC<Props> = (props) => {
  const { failure } = props;
  const t = useMessages('chats');
  if (failure.problem !== LinkProblem.NoDirectPath) return null;

  const { reason, machineUdpPort } = failure;
  const question = QUESTIONS[reason];
  if (!question) return null;

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant='link'
            size='sm'
            className='relative h-auto rounded-sm p-0 text-[length:inherit] font-normal text-description underline decoration-muted-foreground/40 pointer-coarse:after:absolute pointer-coarse:after:-inset-3 hover:text-foreground'
          />
        }
      >
        {t(question)}
      </PopoverTrigger>
      <PopoverContent className='w-80 max-w-[calc(100vw-2rem)] text-[13px]/5'>
        {!machineUdpPort && (
          <React.Fragment>
            <PopoverTitle>{t('runOnMachine')}</PopoverTitle>
            <CommandBlock
              command={`murr udp-port ${SUGGESTED_PORT}`}
              copyLabel={t('copy')}
            />
          </React.Fragment>
        )}
        <p>{t('openPort', { port: machineUdpPort ?? SUGGESTED_PORT })}</p>
      </PopoverContent>
    </Popover>
  );
};
