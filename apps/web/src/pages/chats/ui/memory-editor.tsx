import { ArrowLeftIcon } from 'lucide-react';
import React, { useState } from 'react';

import { ChatsErrorCode, MAIN_MEMORY_FILE } from '@murr/contracts/daemon/chats';
import { Notice } from '@murr/ui/components/notice';
import { Button } from '@murr/ui/primitives/button';
import { Skeleton } from '@murr/ui/primitives/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@murr/ui/primitives/tabs';
import { Textarea } from '@murr/ui/primitives/textarea';

import { useMessages } from '../../../shared/i18n';
import {
  isTooLarge,
  isUnsaved,
  type MemoryVersion,
} from '../model/memory-file';
import { MemoryAction, type AgentMemory } from '../model/use-agent-memory';

import { ConfirmDialog } from './confirm-dialog';
import { MemorySize } from './memory-size';
import { useMemoryReason } from './use-memory-reason';

type Props = {
  memory: AgentMemory;
  isOnline: boolean;
  /** Why nothing can be saved right now. */
  linkNotice?: React.ReactNode;
};

const Shown = { Own: 'own', New: 'new' } as const;
type Shown = (typeof Shown)[keyof typeof Shown];

export const MemoryEditor: React.FC<Props> = (props) => {
  const { memory, isOnline, linkNotice } = props;
  const { file, failure, isSaving } = memory;
  const t = useMessages('agentMemory');
  const chats = useMessages('chats');
  const reasonOf = useMemoryReason();
  const [isDeleting, setIsDeleting] = useState(false);
  const [seenNewer, setSeenNewer] = useState<MemoryVersion | null>(null);
  const opened = memory.opened[file];
  const own = opened?.draft ?? opened?.base.text ?? '';
  const newer = opened?.newer ?? null;
  // One more change brings the user back to the own text.
  const shown: Shown = newer && seenNewer === newer ? Shown.New : Shown.Own;
  const text = shown === Shown.New ? newer!.text : own;
  const isOnMachine = !!opened && (newer ?? opened.base).hash !== null;
  const isBlank = own.trim() === '';
  const canSave =
    isOnline &&
    !isSaving &&
    isUnsaved(opened) &&
    !isTooLarge(file, own) &&
    (!isBlank || isOnMachine);
  const ownFailure = failure?.file === file ? failure : null;

  const save = () => {
    if (!canSave) return;
    // To the machine an empty text means no file.
    if (isBlank) setIsDeleting(true);
    else void memory.save(own);
  };

  const remove = async () => {
    await memory.remove();
    setIsDeleting(false);
  };

  const renderText = () => {
    if (!opened)
      return ownFailure?.action === MemoryAction.Load ? (
        <div className='flex flex-1 flex-col items-start gap-3 p-3'>
          <p className='text-[15px]/5.5 text-muted-foreground'>
            {t(
              ownFailure.code === ChatsErrorCode.MemoryUnreadable
                ? 'unreadable'
                : 'notLoaded',
            )}
          </p>
          <Button variant='secondary' size='sm' onClick={memory.retry}>
            {chats('retry')}
          </Button>
        </div>
      ) : (
        <div
          role='status'
          aria-label={t('loading')}
          className='flex flex-1 flex-col gap-2.5 p-3'
        >
          <Skeleton className='bg-control-active h-4 w-3/5' />
          <Skeleton className='bg-control-active h-4 w-4/5' />
          <Skeleton className='bg-control-active h-4 w-2/5' />
        </div>
      );
    return (
      <Textarea
        // Another file starts from its beginning.
        key={`${file} ${shown}`}
        value={text}
        readOnly={shown === Shown.New}
        aria-label={t('text', { file })}
        aria-invalid={isTooLarge(file, text) || undefined}
        placeholder={
          shown === Shown.New
            ? t('noNewText')
            : t(file === MAIN_MEMORY_FILE ? 'emptyMain' : 'emptyTopic')
        }
        onChange={(event) => memory.edit(event.target.value)}
        onKeyDown={(event) => {
          if (event.code !== 'KeyS' || !(event.ctrlKey || event.metaKey))
            return;
          event.preventDefault();
          if (shown === Shown.Own) save();
        }}
        className='field-sizing-fixed min-h-0 flex-1 resize-none rounded-none border-0 bg-transparent! p-3 text-base/6 ring-0! md:text-[15px]/6'
      />
    );
  };

  return (
    <div className='flex h-full min-w-0 flex-col'>
      <header className='flex h-10 shrink-0 items-center gap-1 border-b border-input px-1.5 @2xl:hidden'>
        <Button
          variant='ghost'
          size='icon-sm'
          className='pointer-coarse:size-9'
          aria-label={t('backToFiles')}
          onClick={() => memory.choose(null)}
        >
          <ArrowLeftIcon />
        </Button>
        <h2 className='truncate text-sm font-medium'>{file}</h2>
      </header>
      {linkNotice && <div className='px-3 pt-3'>{linkNotice}</div>}
      {newer && (
        <div
          role='status'
          className='mx-3 mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control bg-warning-surface px-3 py-2'
        >
          <p className='min-w-0 flex-1 basis-56 text-[13px]/4.5 text-warning-text'>
            {t(newer.hash === null ? 'deleted' : 'changed')}
          </p>
          <Tabs
            value={shown}
            onValueChange={(value) =>
              setSeenNewer(value === Shown.New ? newer : null)
            }
          >
            <TabsList aria-label={t('versions')}>
              <TabsTrigger value={Shown.Own} className='px-2.5'>
                {t('ownText')}
              </TabsTrigger>
              <TabsTrigger value={Shown.New} className='px-2.5'>
                {t('newText')}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      )}
      {ownFailure &&
        (ownFailure.action === MemoryAction.Save ||
          ownFailure.action === MemoryAction.Delete) && (
          <div className='px-3 pt-3'>
            <Notice variant='destructive'>
              {t(
                ownFailure.action === MemoryAction.Save
                  ? 'notSaved'
                  : 'notDeleted',
                { reason: reasonOf(ownFailure.code) },
              )}
            </Notice>
          </div>
        )}
      {renderText()}
      <footer className='flex h-12 shrink-0 pointer-coarse:h-14 items-center gap-3 border-t border-input pr-3 pl-px'>
        {isOnMachine && (
          <Button
            variant='ghost'
            size='sm'
            className='text-muted-foreground hover:text-destructive'
            disabled={!isOnline || isSaving}
            onClick={() => setIsDeleting(true)}
          >
            {t('deleteFile')}
          </Button>
        )}
        <div className='ml-auto flex min-w-0 items-center gap-3 text-[13px] text-muted-foreground'>
          {opened && <MemorySize file={file} text={text} />}
          <span role='status' className='truncate empty:hidden'>
            {memory.isSaved && t('saved')}
          </span>
          {shown === Shown.New ? (
            <Button size='sm' onClick={memory.takeNewer}>
              {t('takeNew')}
            </Button>
          ) : (
            <Button size='sm' disabled={!canSave} onClick={save}>
              {t(isSaving ? 'saving' : newer ? 'saveOwn' : 'save')}
            </Button>
          )}
        </div>
      </footer>
      <ConfirmDialog
        isOpen={isDeleting}
        onClose={() => setIsDeleting(false)}
        title={t('deleteTitle', { file })}
        text={t('deleteText')}
        cancelLabel={t('cancel')}
        confirmLabel={t('deleteFile')}
        isPending={!isOnline || isSaving}
        onConfirm={() => void remove()}
      />
    </div>
  );
};
