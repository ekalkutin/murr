import {
  ShieldCheckIcon,
  ShieldOffIcon,
  ShieldQuestionMarkIcon,
  ShieldXIcon,
} from 'lucide-react';
import type React from 'react';

import {
  ApprovalOptionKind,
  ApprovalStatus,
  type ApprovalDto,
  type ApprovalOptionDto,
} from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';

import { RequestCard, RequestRecord } from './request-card';

type Props = {
  approval: ApprovalDto;
  isDisabled: boolean;
  onAnswer: (optionId: string) => void;
};

const RECORDS = {
  [ApprovalStatus.Approved]: {
    title: 'approvalApproved',
    icon: ShieldCheckIcon,
  },
  [ApprovalStatus.Rejected]: { title: 'approvalRejected', icon: ShieldXIcon },
  [ApprovalStatus.Expired]: { title: 'approvalExpired', icon: ShieldOffIcon },
} as const;

export const ApprovalCard: React.FC<Props> = (props) => {
  const { approval, isDisabled, onAnswer } = props;
  const { title, description, options, status } = approval;
  const t = useMessages('chats');

  if (status !== ApprovalStatus.Pending) {
    const record = RECORDS[status];
    return (
      <RequestRecord icon={record.icon} title={t(record.title)}>
        <p className='font-mono text-xs/5 wrap-anywhere'>{title}</p>
      </RequestRecord>
    );
  }

  const approving = options.filter(
    ({ kind }) => kind === ApprovalOptionKind.Approve,
  );
  const rejecting = options.filter(
    ({ kind }) => kind === ApprovalOptionKind.Reject,
  );

  // The runtime names options in English. Only a choice of several needs that.
  const nameOf = ({ kind, name }: ApprovalOptionDto): string => {
    if (kind === ApprovalOptionKind.Approve)
      return approving.length === 1 ? t('approve') : name;
    return rejecting.length === 1 ? t('reject') : name;
  };

  return (
    <RequestCard icon={ShieldQuestionMarkIcon}>
      <h3 className='text-sm/5 font-semibold'>{t('approvalTitle')}</h3>
      <p className='mt-1.5 font-mono text-[13px]/5 wrap-anywhere text-description'>
        {title}
      </p>
      {description && (
        <p className='mt-1.5 text-[13px]/5 text-muted-foreground'>
          {description}
        </p>
      )}
      <div className='mt-3 flex flex-wrap justify-end gap-1.5'>
        {[...rejecting, ...approving].map((option) => {
          const { id } = option;
          const isMain = id === approving.at(-1)?.id;

          return (
            <Button
              key={id}
              variant={isMain ? 'default' : 'ghost'}
              className={`rounded-full px-3 ${isMain ? '' : 'text-muted-foreground'}`}
              disabled={isDisabled}
              onClick={() => onAnswer(id)}
            >
              {nameOf(option)}
            </Button>
          );
        })}
      </div>
    </RequestCard>
  );
};
