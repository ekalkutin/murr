export type RememberedDevices = Readonly<{
  machineId: string;
  /** Открытые ключи, SPKI DER в Base64. */
  publicKeys: readonly string[];
  revokedDeviceIds: readonly string[];
}>;

export abstract class DevicesStore {
  /** Негодный файл считает пустым: список придёт с сервера. */
  public abstract load(machineId: string): RememberedDevices | null;
  public abstract save(devices: RememberedDevices): void;
  public abstract delete(): void;
}
