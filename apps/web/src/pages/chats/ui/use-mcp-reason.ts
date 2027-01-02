import { ChatsErrorCode, McpLimits } from '@murr/contracts/daemon/chats';

import { useMessages } from '../../../shared/i18n';

/** What went wrong and what to do about it. */
export const useMcpReason = () => {
  const t = useMessages('agentMcp');

  return (code: ChatsErrorCode): string => {
    switch (code) {
      case ChatsErrorCode.McpServerNotFound:
        return t('reasonNotFound');
      case ChatsErrorCode.McpNameTaken:
        return t('reasonNameTaken');
      case ChatsErrorCode.McpServersFull:
        return t('reasonFull', { count: McpLimits.serversMaxCount });
      case ChatsErrorCode.McpSecretNeeded:
        return t('reasonSecretNeeded');
      case ChatsErrorCode.McpUnreadable:
        return t('reasonUnreadable');
      case ChatsErrorCode.McpSignInUnsupported:
        return t('reasonSignInUnsupported');
      case ChatsErrorCode.McpReturnRefused:
        return t('reasonReturnRefused');
      case ChatsErrorCode.McpSignInUnavailable:
        return t('reasonSignInUnavailable');
      case ChatsErrorCode.McpSignInUnknown:
        return t('reasonSignInUnknown');
      case ChatsErrorCode.McpSignInRefused:
        return t('reasonSignInRefused');
      case ChatsErrorCode.StorageFailed:
        return t('reasonStorage');
      case ChatsErrorCode.InvalidCommand:
        return t('reasonOutdated');
      default:
        return t('reasonOther');
    }
  };
};
