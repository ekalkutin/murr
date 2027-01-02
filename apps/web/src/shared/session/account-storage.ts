const PREFIX = 'murr:account:';

const prefixOf = (accountId: string): string => `${PREFIX}${accountId}:`;

const storedNames = (prefix: string): string[] => {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length));
  } catch {
    return [];
  }
};

/**
 * What this device keeps for an account until it signs out. Other windows see
 * a change at once.
 */
export class AccountStorage {
  private readonly prefix: string;
  private readonly listeners = new Set<() => void>();
  /** What the browser refused to store lasts as long as the page. */
  private readonly unsaved = new Map<string, string>();

  constructor(accountId: string) {
    this.prefix = prefixOf(accountId);
  }

  public get(name: string): string | null {
    const unsaved = this.unsaved.get(name);
    if (unsaved !== undefined) return unsaved;
    try {
      return localStorage.getItem(this.prefix + name);
    } catch {
      return null;
    }
  }

  public set(name: string, value: string | null): void {
    this.unsaved.delete(name);
    try {
      if (value === null) localStorage.removeItem(this.prefix + name);
      else localStorage.setItem(this.prefix + name, value);
    } catch {
      if (value !== null) this.unsaved.set(name, value);
    }
    for (const listener of this.listeners) listener();
  }

  public names(): string[] {
    return [...new Set([...storedNames(this.prefix), ...this.unsaved.keys()])];
  }

  public clear(): void {
    for (const name of this.names()) this.set(name, null);
  }

  /** Returns a function that stops listening. */
  public readonly subscribe = (listener: () => void): (() => void) => {
    const handleOtherWindow = ({ key }: StorageEvent) => {
      if (key === null || key.startsWith(this.prefix)) listener();
    };
    this.listeners.add(listener);
    window.addEventListener('storage', handleOtherWindow);
    return () => {
      this.listeners.delete(listener);
      window.removeEventListener('storage', handleOtherWindow);
    };
  };
}
