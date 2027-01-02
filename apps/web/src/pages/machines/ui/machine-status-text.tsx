import type React from 'react';

import {
  MachineStatus,
  MachineUpdateStatus,
  type MachineDto,
} from '@murr/contracts/server/machines';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatMoment } from '../lib/format-moment';
import { START_COMMAND, UPDATE_COMMAND } from '../lib/murr-commands';

import { CommandHint } from './command-hint';

type Props = {
  machine: MachineDto;
  isStale: boolean;
};

/** Says only what matters most, the dot on the tile shows the connection. */
export const MachineStatusText: React.FC<Props> = (props) => {
  const { machine, isStale } = props;
  const { lastSeenAt, status, updateStatus } = machine;
  const { locale } = useLanguage();
  const t = useMessages('machinesPage');

  if (isStale) return t('unknownStatus');
  if (updateStatus === MachineUpdateStatus.Updating) return t('updating');
  if (updateStatus === MachineUpdateStatus.Failed)
    return (
      <span className='text-destructive'>
        <CommandHint command={UPDATE_COMMAND}>{t('updateFailed')}</CommandHint>
      </span>
    );
  if (status === MachineStatus.Online) return t('online');
  if (lastSeenAt)
    return t('offlineSince', { moment: formatMoment(lastSeenAt, locale) });

  return <CommandHint command={START_COMMAND}>{t('neverSeen')}</CommandHint>;
};
