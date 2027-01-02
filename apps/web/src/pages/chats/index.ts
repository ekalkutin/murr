import { lazy } from 'react';

export { chatsNamespaces } from './i18n/messages';

// The marks let a build without the page leave it out.

export const ChatsPage = /* @__PURE__ */ lazy(async () => {
  const { ChatsPage } = await import('./ui/chats-page');
  return { default: ChatsPage };
});

/** Keeps the links to machines, so it has to outlive the page. */
export const ChatsProvider = /* @__PURE__ */ lazy(async () => {
  if (import.meta.env.DEV) {
    const { SwitchableChatsProvider } =
      await import('./mock/switchable-chats-provider');
    return { default: SwitchableChatsProvider };
  }
  const { MachineChatsProvider } = await import('./ui/machine-chats-provider');
  return { default: MachineChatsProvider };
});
