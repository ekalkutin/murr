export type RememberedDevices = Readonly<{
  machineId: string;
  /** Открытые ключи, SPKI DER в Base64. */
  publicKeys: readonly string[];
  revokedDeviceIds: readonly string[];
}>;

export abstract class DevicesStore {
  /**
   * В негодном списке ключей нет, они придут с сервера. Отозванные лежат
   * отдельно и от этого не теряются.
   */
  public abstract load(machineId: string): RememberedDevices | null;
  /** Отозванных только добавляет к прежним. */
  public abstract save(devices: RememberedDevices): void;
  /** Отозванные остаются. */
  public abstract forgetKeys(): void;
  public abstract delete(): void;
}
