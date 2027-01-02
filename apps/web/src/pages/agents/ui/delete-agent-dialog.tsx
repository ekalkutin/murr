import { Trash2Icon } from 'lucide-react';
import type React from 'react';

import type { AgentDto } from '@murr/contracts/server/agents';
import { Notice } from '@murr/ui/components/notice';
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

import { errorKey, useErrorText } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { useDeleteAgentMutation } from '../api/agents-api';

type Props = {
  agent: AgentDto;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
};

export const DeleteAgentDialog: React.FC<Props> = (props) => {
  const { agent, isOpen, setIsOpen } = props;
  const { id, name } = agent;
  const [deleteAgent, { error, isLoading, isSuccess }] =
    useDeleteAgentMutation();
  const t = useMessages('agentsPage');
  const errorText = useErrorText();

  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2Icon className='size-5' />
          </AlertDialogMedia>
          <AlertDialogTitle>{t('deleteTitle', { name })}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('deleteDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <Notice variant='destructive'>
            {errorText({ message: errorKey(error) })}
          </Notice>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel variant='ghost' size='lg'>
            {t('cancel')}
          </AlertDialogCancel>
          <Button
            size='lg'
            variant='destructive'
            disabled={isLoading || isSuccess}
            onClick={() => void deleteAgent(id)}
          >
            {t('delete')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
