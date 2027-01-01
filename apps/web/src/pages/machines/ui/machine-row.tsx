import type React from 'react';

import {
  MachineStatus,
  type MachineDto,
} from '@murr/contracts/server/machines';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from '@murr/ui/primitives/item';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatMoment } from '../lib/format-moment';

import { UnpairButton } from './unpair-button';

type Props = {
  machine: MachineDto;
  isStale: boolean;
};

export const MachineRow: React.FC<Props> = (props) => {
  const { machine, isStale } = props;
  const { lastSeenAt, name, status } = machine;
  const { locale } = useLanguage();
  const t = useMessages('machinesPage');
  const isOnline = !isStale && status === MachineStatus.Online;

  const statusText = () => {
    if (isStale) return t('unknownStatus');
    if (isOnline) return t('online');
    if (!lastSeenAt) return t('neverSeen');
    return t('offlineSince', { moment: formatMoment(lastSeenAt, locale) });
  };

  return (
    <Item role='listitem'>
      <ItemContent>
        <ItemTitle>{name}</ItemTitle>
        <ItemDescription>
          <span
            aria-hidden
            className={`size-1.5 shrink-0 -translate-y-0.5 rounded-full ${isOnline ? 'bg-success' : 'inset-ring inset-ring-current'}`}
          />
          {statusText()}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <UnpairButton machine={machine} />
      </ItemActions>
    </Item>
  );
};
