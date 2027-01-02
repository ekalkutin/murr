import {
  ShieldCheckIcon,
  ShieldOffIcon,
  ShieldQuestionMarkIcon,
  ShieldXIcon,
} from 'lucide-react';
import React from 'react';

import {
  ApprovalOptionKind,
  ApprovalStatus,
  type ApprovalDto,
  type ApprovalOptionDto,
} from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import {
  headingMessage,
  optionMessage,
  splitDescription,
} from '../lib/adapter-wording';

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
  const { reason, details } = splitDescription(title, description);
  // Without details it is the command itself, whatever it is called.
  const heading = details ? headingMessage(title) : null;
  const subject = (
    <React.Fragment>
      <p
        className={`wrap-anywhere whitespace-pre-wrap ${heading ? '' : 'font-mono'}`}
      >
        {heading ? t(heading) : title}
      </p>
      {details && (
        <p className='mt-1.5 font-mono wrap-anywhere whitespace-pre-wrap'>
          {details}
        </p>
      )}
    </React.Fragment>
  );

  if (status !== ApprovalStatus.Pending) {
    const record = RECORDS[status];
    return (
      <RequestRecord icon={record.icon} title={t(record.title)}>
        <div className='text-xs/5'>{subject}</div>
      </RequestRecord>
    );
  }

  const approving = options.filter(
    ({ kind }) => kind === ApprovalOptionKind.Approve,
  );
  const rejecting = options.filter(
    ({ kind }) => kind === ApprovalOptionKind.Reject,
  );

  // Only a choice of several needs the names that the runtime gives.
  const nameOf = ({ kind, name }: ApprovalOptionDto): string => {
    const isApproving = kind === ApprovalOptionKind.Approve;
    const similar = isApproving ? approving : rejecting;
    if (similar.length === 1) return t(isApproving ? 'approve' : 'reject');
    const message = optionMessage(name);
    return message ? t(message) : name;
  };

  return (
    <RequestCard icon={ShieldQuestionMarkIcon}>
      <h3 className='text-sm/5 font-semibold'>{t('approvalTitle')}</h3>
      <div className='mt-1.5 text-[13px]/5 text-description'>{subject}</div>
      {reason && (
        <p className='mt-1.5 text-[13px]/5 wrap-anywhere whitespace-pre-wrap text-muted-foreground'>
          {t('approvalReason', { reason })}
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
