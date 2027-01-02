import type React from 'react';

import { Notice } from '@murr/ui/components/notice';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@murr/ui/primitives/alert-dialog';
import { Button } from '@murr/ui/primitives/button';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  text: string;
  error?: string | null;
  cancelLabel: string;
  confirmLabel: string;
  isPending?: boolean;
  onConfirm: () => void;
};

export const ConfirmDialog: React.FC<Props> = (props) => {
  const { isOpen, onClose, title, text, error } = props;
  const { cancelLabel, confirmLabel, isPending, onConfirm } = props;

  return (
    <AlertDialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <Notice variant='destructive'>{error}</Notice>}
        <AlertDialogFooter>
          <AlertDialogCancel variant='ghost' size='lg'>
            {cancelLabel}
          </AlertDialogCancel>
          <Button
            size='lg'
            variant='destructive'
            disabled={isPending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
