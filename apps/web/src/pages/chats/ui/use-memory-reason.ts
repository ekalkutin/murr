import { ChatsErrorCode, MemoryLimits } from '@murr/contracts/daemon/chats';

import { useMessages } from '../../../shared/i18n';

/** Goes on after “Not saved:” and the like. */
export const useMemoryReason = () => {
  const t = useMessages('agentMemory');

  return (code: ChatsErrorCode): string => {
    switch (code) {
      case ChatsErrorCode.MemoryChanged:
        return t('reasonChanged');
      case ChatsErrorCode.MemoryFull:
        return t('reasonFull', { count: MemoryLimits.topicsMaxCount });
      case ChatsErrorCode.MemoryTooLarge:
        return t('reasonTooLarge');
      case ChatsErrorCode.MemoryUnreadable:
        return t('reasonUnreadable');
      case ChatsErrorCode.StorageFailed:
        return t('reasonStorage');
      default:
        return t('reasonOther');
    }
  };
};
