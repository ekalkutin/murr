import type React from 'react';

import { useMessages } from '../../../shared/i18n';
import { isUnsaved, type ListedMemoryFile } from '../model/memory-file';
import type { AgentMemory } from '../model/use-agent-memory';

import { ClearMemory } from './clear-memory';
import { MemoryFileRow } from './memory-file-row';

type Props = {
  agentName: string;
  memory: AgentMemory;
  isOnline: boolean;
};

export const MemoryFiles: React.FC<Props> = (props) => {
  const { agentName, memory, isOnline } = props;
  const { shown, opened, file: openFile, choose } = memory;
  const t = useMessages('agentMemory');

  const renderGroup = (title: string, files: ListedMemoryFile[]) => (
    <section>
      <h2 className='flex h-7 items-center px-2 text-[13px] font-medium text-muted-foreground'>
        {title}
      </h2>
      <ul className='flex flex-col gap-0.5'>
        {files.map((listed) => (
          <li key={listed.file}>
            <MemoryFileRow
              listed={listed}
              isOpen={listed.file === openFile}
              isUnsaved={isUnsaved(opened[listed.file])}
              onOpen={() => choose(listed.file)}
            />
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <nav aria-label={t('files')} className='flex h-full flex-col'>
      <div className='flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-1'>
        {renderGroup(t('always'), [shown.main])}
        {shown.topics.length > 0 && renderGroup(t('topics'), shown.topics)}
      </div>
      {!memory.isEmpty && (
        <footer className='flex h-12 shrink-0 pointer-coarse:h-14 items-center border-t border-input px-px'>
          <ClearMemory
            agentName={agentName}
            isDisabled={!isOnline || memory.isSaving}
            onClear={memory.clear}
          />
        </footer>
      )}
    </nav>
  );
};
