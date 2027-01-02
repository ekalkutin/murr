import { lazy } from 'react';

export { chatsNamespaces } from './i18n/messages';

/** The mark lets a build without the page leave it out. */
export const ChatsPage = /* @__PURE__ */ lazy(async () => {
  const { ChatsPage } = await import('./ui/chats-page');
  return { default: ChatsPage };
});
