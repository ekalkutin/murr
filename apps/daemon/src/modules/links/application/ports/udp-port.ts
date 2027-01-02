/** Порт, который пользователь открыл в firewall для прямых связей. */
export abstract class UdpPort {
  /** `null`, если подойдёт любой. */
  public abstract get(): number | null;
  public abstract set(port: number | null): void;
}
