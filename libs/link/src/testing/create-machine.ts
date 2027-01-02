import { toBase64 } from '../base64.ts';

/** A machine with a key of its own, as the daemon would make it. */
export const createMachine = async () => {
  const keys = await crypto.subtle.generateKey('Ed25519', false, [
    'sign',
    'verify',
  ]);
  if (!('publicKey' in keys)) throw new Error('Ed25519 makes pairs of keys');
  return {
    id: crypto.randomUUID(),
    publicKey: toBase64(
      new Uint8Array(await crypto.subtle.exportKey('spki', keys.publicKey)),
    ),
    sign: async (text: string): Promise<string> =>
      toBase64(
        new Uint8Array(
          await crypto.subtle.sign(
            'Ed25519',
            keys.privateKey,
            new TextEncoder().encode(text),
          ),
        ),
      ),
  };
};
