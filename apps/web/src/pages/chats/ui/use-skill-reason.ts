import { ChatsErrorCode, SkillLimits } from '@murr/contracts/daemon/chats';

import { useMessages } from '../../../shared/i18n';

/** What went wrong and what to do about it. */
export const useSkillReason = () => {
  const t = useMessages('agentSkills');

  return (code: ChatsErrorCode): string => {
    switch (code) {
      case ChatsErrorCode.SkillLinkInvalid:
        return t('reasonLinkInvalid');
      case ChatsErrorCode.SkillSourceNotFound:
        return t('reasonSourceNotFound');
      case ChatsErrorCode.SkillSourceUnavailable:
        return t('reasonSourceUnavailable');
      case ChatsErrorCode.SkillSourceTooLarge:
        return t('reasonSourceTooLarge');
      case ChatsErrorCode.SkillNotFound:
        return t('reasonNotFound');
      case ChatsErrorCode.SkillTooLarge:
        return t('reasonTooLarge');
      case ChatsErrorCode.SkillUnsafe:
        return t('reasonUnsafe');
      case ChatsErrorCode.SkillNameTaken:
        return t('reasonNameTaken');
      case ChatsErrorCode.SkillsFull:
        return t('reasonFull', { count: SkillLimits.skillsPerAgentMaxCount });
      case ChatsErrorCode.SkillsUnreadable:
        return t('reasonUnreadable');
      case ChatsErrorCode.AgentNotFound:
        return t('reasonAgentNotFound');
      case ChatsErrorCode.StorageFailed:
        return t('reasonStorage');
      case ChatsErrorCode.InvalidCommand:
        return t('reasonOutdated');
      default:
        return t('reasonOther');
    }
  };
};
