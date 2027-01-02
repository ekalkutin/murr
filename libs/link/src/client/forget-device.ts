import type { DeviceStore } from './device-store.ts';
import type { LinkServer } from './link-server.ts';

/**
 * For signing out, and before it: only a signed-in account may revoke. Erases
 * the key even if the server does not answer. Does not throw.
 */
export const forgetDevice = async (
  server: Pick<LinkServer, 'revokeDevice'>,
  store: Pick<DeviceStore, 'find' | 'discard'>,
  accountId: string,
): Promise<void> => {
  try {
    const device = await store.find(accountId);
    if (!device) return;
    await server.revokeDevice(device.id).catch(() => undefined);
    await store.discard(accountId, device.id);
  } catch {
    // Without IndexedDB there is no device to forget.
  }
};
