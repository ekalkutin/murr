/** Порт, который пользователь открыл в firewall для прямых связей. */
export abstract class UdpPort {
  /** `null`, если подойдёт любой. */
  public abstract get(): number | null;
  public abstract set(port: number | null): void;
  /** `false` и тогда, когда порт держит сам Murr. */
  public abstract isFree(port: number): Promise<boolean>;
}

export class UdpPortBusy extends Error {
  constructor(public readonly port: number) {
    super(`UDP port ${port} is taken by another program`);
  }
}
