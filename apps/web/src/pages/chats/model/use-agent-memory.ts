import { useCallback, useEffect, useState } from 'react';

import {
  ChatCommand,
  ChatsErrorCode,
  MAIN_MEMORY_FILE,
  type MemoryFileInfoDto,
} from '@murr/contracts/daemon/chats';

import {
  baseHashOf,
  isUnsaved,
  memoryFilesToShow,
  withDraft,
  withLoaded,
  withNewerTaken,
  withSaved,
  type MemoryFile,
} from './memory-file';
import { MemoryRefusal } from './memory-requests';
import { useChats } from './use-chats';

export const MemoryAction = {
  List: 'list',
  Load: 'load',
  Save: 'save',
  Delete: 'delete',
} as const;
export type MemoryAction = (typeof MemoryAction)[keyof typeof MemoryAction];

export type MemoryFailure = {
  action: MemoryAction;
  file: string | null;
  code: ChatsErrorCode;
};

/** The agent may go on writing while its memory is being cleared. */
const CLEAR_ATTEMPTS = 3;

const refusalCode = (error: unknown): ChatsErrorCode => {
  if (error instanceof MemoryRefusal) return error.code;
  throw error;
};

/** Lives only in the open page: the memory is never kept in the browser. */
export const useAgentMemory = (
  machineId: string,
  agentId: string,
  isOnline: boolean,
) => {
  const { askMemory } = useChats();
  const [listed, setListed] = useState<MemoryFileInfoDto[] | null>(null);
  const [opened, setOpened] = useState<Record<string, MemoryFile>>({});
  const [chosen, setChosen] = useState<string | null>(null);
  const [failure, setFailure] = useState<MemoryFailure | null>(null);
  const [savingFile, setSavingFile] = useState<string | null>(null);
  const [savedFile, setSavedFile] = useState<string | null>(null);

  const shown = memoryFilesToShow(listed ?? [], opened);
  const file = shown.topics.some((topic) => topic.file === chosen)
    ? chosen!
    : MAIN_MEMORY_FILE;

  const change = useCallback(
    (name: string, next: (file: MemoryFile) => MemoryFile) =>
      setOpened((current) => {
        const before = current[name];
        return before ? { ...current, [name]: next(before) } : current;
      }),
    [],
  );

  const refresh = useCallback(
    async (name: string, signal?: AbortSignal) => {
      const list = async () => {
        try {
          const { files } = await askMemory(
            machineId,
            ChatCommand.ListMemory,
            { agentId },
            signal,
          );
          setListed(files);
          setFailure((current) =>
            current?.action === MemoryAction.List ? null : current,
          );
        } catch (error) {
          setFailure({
            action: MemoryAction.List,
            file: null,
            code: refusalCode(error),
          });
        }
      };
      const load = async () => {
        try {
          const loaded = await askMemory(
            machineId,
            ChatCommand.LoadMemory,
            { agentId, file: name },
            signal,
          );
          setOpened((current) => ({
            ...current,
            [name]: withLoaded(current[name], loaded),
          }));
          setFailure((current) =>
            current?.action === MemoryAction.Load && current.file === name
              ? null
              : current,
          );
        } catch (error) {
          const code = refusalCode(error);
          // The list says the same about the whole memory.
          setFailure((current) =>
            current?.action === MemoryAction.List
              ? current
              : { action: MemoryAction.Load, file: name, code },
          );
        }
      };
      await Promise.all([list(), load()]);
    },
    [askMemory, machineId, agentId],
  );

  useEffect(() => {
    if (!isOnline) return;
    const controller = new AbortController();
    const load = () => void refresh(file, controller.signal);
    load();
    // Nobody tells the page what the agent writes.
    window.addEventListener('focus', load);
    return () => {
      controller.abort();
      window.removeEventListener('focus', load);
    };
  }, [refresh, file, isOnline]);

  const write = async (
    action: typeof MemoryAction.Save | typeof MemoryAction.Delete,
    name: string,
    text: string,
  ): Promise<boolean> => {
    const before = opened[name];
    if (!before) return false;
    setSavingFile(name);
    setSavedFile(null);
    setFailure(null);
    try {
      const { hash } = await askMemory(machineId, ChatCommand.SaveMemory, {
        agentId,
        file: name,
        text,
        baseHash: baseHashOf(before),
      });
      change(name, (current) =>
        action === MemoryAction.Delete
          ? withLoaded(undefined, { text, hash })
          : withSaved(current, { text, hash }),
      );
      if (action === MemoryAction.Save) setSavedFile(name);
      void refresh(name);
      return true;
    } catch (error) {
      const code = refusalCode(error);
      if (code === ChatsErrorCode.MemoryChanged) await refresh(name);
      // A draft shows the new text next to itself.
      if (
        code !== ChatsErrorCode.MemoryChanged ||
        action === MemoryAction.Delete
      )
        setFailure({ action, file: name, code });
      return false;
    } finally {
      setSavingFile(null);
    }
  };

  const clear = async (): Promise<ChatsErrorCode | null> => {
    try {
      for (let attempt = 1; attempt <= CLEAR_ATTEMPTS; attempt++) {
        const { files } = await askMemory(machineId, ChatCommand.ListMemory, {
          agentId,
        });
        if (!files.length) {
          setOpened({});
          setChosen(null);
          setSavedFile(null);
          setFailure(null);
          await refresh(MAIN_MEMORY_FILE);
          return null;
        }
        for (const { file: name } of files) await erase(name);
      }
      return ChatsErrorCode.MemoryChanged;
    } catch (error) {
      await refresh(file);
      return refusalCode(error);
    }
  };

  const erase = async (name: string): Promise<void> => {
    const { hash } = await askMemory(machineId, ChatCommand.LoadMemory, {
      agentId,
      file: name,
    });
    try {
      await askMemory(machineId, ChatCommand.SaveMemory, {
        agentId,
        file: name,
        text: '',
        baseHash: hash,
      });
    } catch (error) {
      if (refusalCode(error) !== ChatsErrorCode.MemoryChanged) throw error;
    }
  };

  return {
    isLoaded: listed !== null,
    isEmpty: listed?.length === 0,
    shown,
    opened,
    file,
    /** On a narrow screen the list is shown until a file is chosen. */
    isChosen: chosen === file,
    choose: (name: string | null) => {
      setChosen(name);
      setSavedFile(null);
    },
    failure,
    isSaving: savingFile !== null,
    isSaved: savedFile === file && !isUnsaved(opened[file]),
    hasUnsaved: Object.values(opened).some(isUnsaved),
    edit: (text: string) => {
      change(file, (current) => withDraft(current, text));
      setSavedFile(null);
    },
    takeNewer: () => change(file, withNewerTaken),
    save: (text: string) => write(MemoryAction.Save, file, text),
    remove: async () => {
      const isDone = await write(MemoryAction.Delete, file, '');
      if (isDone) setChosen(null);
      return isDone;
    },
    clear,
    retry: () => void refresh(file),
  };
};
export type AgentMemory = ReturnType<typeof useAgentMemory>;
