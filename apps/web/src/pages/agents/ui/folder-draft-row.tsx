import { FolderIcon, XIcon } from 'lucide-react';
import type React from 'react';

import { AgentsLimits } from '@murr/contracts/server/agents';
import { Button } from '@murr/ui/primitives/button';
import { Input } from '@murr/ui/primitives/input';

import { useErrorText } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { splitPath } from '../lib/split-path';
import type { FolderDraft } from '../model/use-folder-draft';

type Props = {
  ref: React.Ref<HTMLInputElement>;
  draft: FolderDraft;
};

const NOTE_ID = 'agent-folder-note';

/** The Web does not see the folders of a machine, so the path is typed. */
export const FolderDraftRow: React.FC<Props> = (props) => {
  const { ref, draft } = props;
  const { path, problem, change, close, add } = draft;
  const t = useMessages('agentForm');
  const errorText = useErrorText();

  const problemText = (): React.ReactNode => {
    if (!problem) return null;
    if ('error' in problem) return errorText(problem.error);
    const folder = splitPath(problem.path);
    const parent = splitPath(problem.coveredBy);
    const isSame = folder.parent === parent.parent;
    return t(isSame ? 'folderAdded' : 'folderCovered', {
      folder: folder.name,
      parent: parent.name,
    });
  };

  const handleKey = (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    if (event.key === 'Enter') add();
    else close();
  };

  return (
    <li className='grid gap-1 py-1.5 pr-1.5 pl-3'>
      <div className='flex items-center gap-2'>
        <FolderIcon aria-hidden className='size-4 shrink-0 text-description' />
        <Input
          ref={ref}
          autoFocus
          className='h-8 min-w-0 flex-1 rounded-sm border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 aria-invalid:ring-0 pointer-coarse:h-11 dark:bg-transparent'
          value={path ?? ''}
          maxLength={AgentsLimits.folderMaxLength}
          aria-label={t('folderPath')}
          aria-invalid={!!problem}
          aria-describedby={NOTE_ID}
          placeholder={t('folderPlaceholder')}
          autoComplete='off'
          autoCapitalize='none'
          spellCheck={false}
          onChange={(event) => change(event.target.value)}
          onKeyDown={handleKey}
        />
        <Button
          variant='ghost'
          size='icon-sm'
          aria-label={t('cancel')}
          onClick={close}
          className='text-muted-foreground pointer-coarse:size-11'
        >
          <XIcon />
        </Button>
      </div>
      <div className='flex items-center gap-2 pl-6'>
        <p
          id={NOTE_ID}
          role={problem ? 'alert' : undefined}
          className={`min-w-0 flex-1 text-[13px]/4.5 wrap-anywhere ${problem ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {problemText() ?? t('folderPath')}
        </p>
        <Button
          variant='outline'
          size='sm'
          disabled={!path?.trim()}
          onClick={add}
        >
          {t('add')}
        </Button>
      </div>
    </li>
  );
};
