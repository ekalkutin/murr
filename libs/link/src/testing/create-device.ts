import { deviceIdOf, type DeviceIdentity } from '../authentication.ts';
import { toBase64 } from '../base64.ts';

/** A device with a key of its own, as a browser would make it. */
export const createDevice = async (): Promise<
  DeviceIdentity & { publicKey: string }
> => {
  const keys = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify'],
  );
  const publicKey = toBase64(
    new Uint8Array(await crypto.subtle.exportKey('spki', keys.publicKey)),
  );
  return {
    id: await deviceIdOf(publicKey),
    publicKey,
    sign: async (text) =>
      toBase64(
        new Uint8Array(
          await crypto.subtle.sign(
            { name: 'ECDSA', hash: 'SHA-256' },
            keys.privateKey,
            new TextEncoder().encode(text),
          ),
        ),
      ),
  };
};
