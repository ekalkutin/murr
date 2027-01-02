import { deviceIdOf, type DeviceIdentity } from '../authentication.ts';
import { toBase64 } from '../base64.ts';

const DATABASE = 'murr-link';
const VERSION = 1;
const DEVICES = 'devices';
const MACHINES = 'machines';

const KEY_ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGNATURE_ALGORITHM = { name: 'ECDSA', hash: 'SHA-256' };

export type DeviceKey = DeviceIdentity & Readonly<{ publicKey: string }>;

/** What this browser remembers about links, apart for every account. */
export type DeviceStore = Readonly<{
  /** Creates a key the first time and after `discard()`. */
  provide: (accountId: string) => Promise<DeviceKey>;
  /** `null` if the account has never been used here. */
  find: (accountId: string) => Promise<DeviceKey | null>;
  /** Forgets the key only if it is still this one. */
  discard: (accountId: string, deviceId: string) => Promise<void>;
  /**
   * Remembers the key of the machine the first time. Later returns `false` if the
   * key is not the same: a machine never changes it.
   */
  trustMachine: (
    accountId: string,
    machineId: string,
    publicKey: string,
  ) => Promise<boolean>;
  /** The private keys cannot be restored afterwards. */
  clear: () => Promise<void>;
}>;

type StoredDevice = Readonly<{
  id: string;
  publicKey: string;
  /** Not extractable: even a script of this page cannot read it. */
  privateKey: CryptoKey;
}>;

const resultOf = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const open = async (): Promise<IDBDatabase> => {
  const request = indexedDB.open(DATABASE, VERSION);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(DEVICES);
    request.result.createObjectStore(MACHINES);
  };
  const database = await resultOf(request);
  // Otherwise another tab could not upgrade or delete the database.
  database.onversionchange = () => database.close();
  return database;
};

const inStore = async <T>(
  name: string,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => Promise<T>,
): Promise<T> => {
  const database = await open();
  try {
    const transaction = database.transaction(name, mode);
    const isDone = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    const [result] = await Promise.all([
      work(transaction.objectStore(name)),
      isDone,
    ]);
    return result;
  } finally {
    database.close();
  }
};

/** Keeps what is there: another tab may have been the first. */
const addOnce = async <T>(
  store: IDBObjectStore,
  key: string,
  value: T,
): Promise<T> => {
  const existing = (await resultOf(store.get(key))) as T | undefined;
  if (existing !== undefined) return existing;
  await resultOf(store.put(value, key));
  return value;
};

const createDevice = async (): Promise<StoredDevice> => {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    KEY_ALGORITHM,
    false,
    ['sign', 'verify'],
  );
  const exported = toBase64(
    new Uint8Array(await crypto.subtle.exportKey('spki', publicKey)),
  );
  return {
    id: await deviceIdOf(exported),
    publicKey: exported,
    privateKey,
  };
};

const toKey = ({ id, publicKey, privateKey }: StoredDevice): DeviceKey => ({
  id,
  publicKey,
  sign: async (text) =>
    toBase64(
      new Uint8Array(
        await crypto.subtle.sign(
          SIGNATURE_ALGORITHM,
          privateKey,
          new TextEncoder().encode(text),
        ),
      ),
    ),
});

const findDevice = (accountId: string): Promise<StoredDevice | undefined> =>
  inStore(DEVICES, 'readonly', (store) => resultOf(store.get(accountId)));

export const createDeviceStore = (): DeviceStore => ({
  find: async (accountId) => {
    const device = await findDevice(accountId);
    return device ? toKey(device) : null;
  },
  provide: async (accountId) => {
    const existing = await findDevice(accountId);
    if (existing) return toKey(existing);
    // A transaction does not wait for cryptography, so the key comes first.
    const created = await createDevice();
    return toKey(
      await inStore(DEVICES, 'readwrite', (store) =>
        addOnce(store, accountId, created),
      ),
    );
  },
  discard: (accountId, deviceId) =>
    inStore(DEVICES, 'readwrite', async (store) => {
      const device: StoredDevice | undefined = await resultOf(
        store.get(accountId),
      );
      if (device?.id === deviceId) await resultOf(store.delete(accountId));
    }),
  trustMachine: (accountId, machineId, publicKey) =>
    inStore(
      MACHINES,
      'readwrite',
      async (store) =>
        (await addOnce(store, `${accountId}/${machineId}`, publicKey)) ===
        publicKey,
    ),
  clear: async () => {
    for (const name of [DEVICES, MACHINES])
      await inStore(name, 'readwrite', (store) => resultOf(store.clear()));
  },
});
