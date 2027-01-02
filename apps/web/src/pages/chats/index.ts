import { lazy } from 'react';

export { chatsNamespaces } from './i18n/messages';
export { captureMcpReturn } from './model/mcp-return';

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

/** Inside `ChatsProvider`, for the person who is signed in. */
export const McpReturnPage = /* @__PURE__ */ lazy(async () => {
  const { McpReturnPage } = await import('./ui/mcp-return-page');
  return { default: McpReturnPage };
});

/** For a browser without an account, which cannot reach the machine. */
export const McpReturnAddress = /* @__PURE__ */ lazy(async () => {
  const { McpReturnAddress } = await import('./ui/mcp-return-address');
  return { default: McpReturnAddress };
});
