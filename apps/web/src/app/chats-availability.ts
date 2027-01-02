/** Users do not see chats until the owner opens them for everybody. */
export const HAS_CHATS =
  import.meta.env.DEV || import.meta.env.VITE_CHATS === 'on';
