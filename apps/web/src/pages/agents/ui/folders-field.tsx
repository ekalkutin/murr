import { FolderIcon, PlusIcon, XIcon } from 'lucide-react';
import type React from 'react';

import { AgentsLimits } from '@murr/contracts/server/agents';
import { Button } from '@murr/ui/primitives/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@murr/ui/primitives/field';
import { Input } from '@murr/ui/primitives/input';

import { useErrorText, type FormError } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { splitPath } from '../lib/split-path';

type Props = {
  ref?: React.Ref<HTMLInputElement>;
  value: string[];
  onChange: (folders: string[]) => void;
  /** A path that is still being typed. */
  draft: string;
  setDraft: (draft: string) => void;
  /** Moves the draft to the folders. */
  onAdd: () => void;
  error?: FormError;
  /** The agent exists and keeps working with the former folders for a while. */
  isChanged: boolean;
};

const ElementId = {
  Input: 'agent-folder',
  Message: 'agent-folder-message',
} as const;

export const FoldersField: React.FC<Props> = (props) => {
  const { ref, value, onChange, draft, setDraft, onAdd, error, isChanged } =
    props;
  const t = useMessages('agentForm');
  const errorText = useErrorText();

  const addOnEnter = (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter' || !draft.trim()) return;
    event.preventDefault();
    onAdd();
  };

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={ElementId.Input}>
        {t('folders')}
        <span className='font-normal text-muted-foreground'>
          {t('optional')}
        </span>
      </FieldLabel>
      {value.length > 0 && (
        <ul className='grid gap-1'>
          {value.map((folder) => {
            const { name, parent } = splitPath(folder);

            return (
              <li
                key={folder}
                className='murr-field flex min-h-11 items-center gap-2.5 rounded-md border py-1 pr-1 pl-3'
              >
                <FolderIcon
                  aria-hidden
                  className='size-4 shrink-0 text-muted-foreground'
                />
                <span className='grid min-w-0 flex-1 text-[13px]/4.5'>
                  <span className='truncate'>{name}</span>
                  {parent && (
                    <span className='truncate text-xs text-muted-foreground'>
                      {parent}
                    </span>
                  )}
                </span>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label={t('removeFolder', { name: folder })}
                  onClick={() => onChange(value.filter((it) => it !== folder))}
                  className='text-muted-foreground pointer-coarse:size-9'
                >
                  <XIcon />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <div className='flex gap-2'>
        <Input
          ref={ref}
          className='murr-field min-w-0 flex-1 pointer-coarse:h-11'
          id={ElementId.Input}
          value={draft}
          maxLength={AgentsLimits.folderMaxLength}
          placeholder={t('folderPlaceholder')}
          autoComplete='off'
          autoCapitalize='none'
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={addOnEnter}
          aria-invalid={!!error}
          aria-describedby={ElementId.Message}
        />
        <Button
          variant='secondary'
          size='icon'
          aria-label={t('addFolder')}
          disabled={!draft.trim()}
          onClick={onAdd}
        >
          <PlusIcon />
        </Button>
      </div>
      {error ? (
        <FieldError id={ElementId.Message}>{errorText(error)}</FieldError>
      ) : (
        <FieldDescription id={ElementId.Message}>
          {t(isChanged ? 'foldersChanged' : 'foldersNote')}
        </FieldDescription>
      )}
    </Field>
  );
};
