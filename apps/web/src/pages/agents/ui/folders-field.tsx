import { PlusIcon } from 'lucide-react';
import React, { useEffect, useImperativeHandle, useRef } from 'react';

import { AgentsLimits, AgentsValidation } from '@murr/contracts/server/agents';
import { Button } from '@murr/ui/primitives/button';
import { FieldDescription, FieldError } from '@murr/ui/primitives/field';

import { useErrorText, type FormError } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { splitPath } from '../lib/split-path';
import type { FolderDraft } from '../model/use-folder-draft';

import { FolderDraftRow } from './folder-draft-row';
import { FolderRow } from './folder-row';

type Props = {
  ref?: React.Ref<{ focus: () => void }>;
  value: string[];
  onChange: (folders: string[]) => void;
  draft: FolderDraft;
  error?: FormError;
  /** The agent exists and keeps working with the former folders for a while. */
  isChanged: boolean;
};

const ElementId = {
  Title: 'agent-folders-title',
  Message: 'agent-folders-message',
} as const;

export const FoldersField: React.FC<Props> = (props) => {
  const { ref, value, onChange, draft, error, isChanged } = props;
  const { path, problem } = draft;
  const t = useMessages('agentForm');
  const errorText = useErrorText();
  const addButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const isAdding = path !== null;
  const wasAdding = useRef(isAdding);
  const isFull = value.length >= AgentsLimits.foldersMaxCount;
  const highlighted = problem && 'coveredBy' in problem && problem.coveredBy;

  const focus = () => (input.current ?? addButton.current)?.focus();
  useImperativeHandle(ref, () => ({ focus }));

  // The row that had the focus is gone, and the keyboard would start over.
  useEffect(() => {
    if (wasAdding.current && !isAdding) addButton.current?.focus();
    wasAdding.current = isAdding;
  }, [isAdding]);

  const remove = (folder: string) => {
    onChange(value.filter((it) => it !== folder));
    focus();
  };

  return (
    <div
      role='group'
      aria-labelledby={ElementId.Title}
      aria-describedby={ElementId.Message}
      className='grid gap-2'
    >
      <p
        id={ElementId.Title}
        className='text-[13px]/4.5 font-medium text-description'
      >
        {t('folders')}
      </p>
      <ul className='divide-y divide-input overflow-hidden rounded-md border border-input bg-(--control)'>
        <FolderRow name={t('ownFolder')} note={t('ownFolderNote')} />
        {value.map((folder) => {
          const { name, parent } = splitPath(folder);

          return (
            <FolderRow
              key={folder}
              name={name}
              note={parent}
              path={folder}
              isHighlighted={folder === highlighted}
              onRemove={() => remove(folder)}
            />
          );
        })}
        {isAdding ? (
          <FolderDraftRow ref={input} draft={draft} />
        ) : (
          <li>
            <Button
              ref={addButton}
              variant='ghost'
              disabled={isFull}
              onClick={draft.open}
              className='h-10 w-full justify-start gap-2 rounded-t-none rounded-b-md px-3 text-[13px] focus-visible:ring-inset pointer-coarse:h-11'
            >
              <PlusIcon aria-hidden className='text-description' />
              {t('addFolder')}
            </Button>
          </li>
        )}
      </ul>
      <div id={ElementId.Message} className='empty:hidden'>
        {error && <FieldError>{errorText(error)}</FieldError>}
        {isFull && !error && (
          <FieldDescription>
            {errorText({ message: AgentsValidation.TooManyFolders })}
          </FieldDescription>
        )}
        {isChanged && !error && (
          <FieldDescription>{t('foldersChanged')}</FieldDescription>
        )}
      </div>
    </div>
  );
};
