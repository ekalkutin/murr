import { useState } from 'react';

import { agentFoldersSchema } from '@murr/contracts/server/agents';

import type { FormError } from '../../../shared/errors';
import { coveringFolder } from '../lib/covering-folder';

type Problem = { error: FormError } | { path: string; coveredBy: string };

/** A folder that is being typed and is not in the list yet. */
export const useFolderDraft = (
  readFolders: () => string[],
  changeFolders: (folders: string[]) => void,
) => {
  const [path, setPath] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  const change = (next: string | null) => {
    setPath(next);
    setProblem(null);
  };

  /** Says whether nothing is left to correct. */
  const add = (): boolean => {
    const added = path?.trim();
    if (!added) {
      change(null);
      return true;
    }

    const folders = readFolders();
    const coveredBy = coveringFolder(folders, added);
    if (coveredBy !== undefined) {
      setProblem({ path: added, coveredBy });
      return false;
    }

    const checked = agentFoldersSchema.safeParse([...folders, added]);
    if (!checked.success) {
      setProblem({ error: { message: checked.error.issues[0]?.message } });
      return false;
    }

    changeFolders(checked.data);
    change(null);
    return true;
  };

  return {
    path,
    problem,
    change,
    open: () => change(''),
    close: () => change(null),
    add,
  };
};

export type FolderDraft = ReturnType<typeof useFolderDraft>;
