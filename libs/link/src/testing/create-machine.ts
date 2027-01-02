import { toBase64 } from '../base64.ts';

/** A machine with a key of its own, as the daemon would make it. */
export const createMachine = async () => {
  const keys = (await crypto.subtle.generateKey({ name: 'Ed25519' }, false, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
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
