export type LinkCrashes = Readonly<{
  /** Осталась от процесса, который не остановили, а он упал. */
  hasOpenLink: boolean;
  /** Когда daemon запускался после падения, по часам системы. */
  crashedAt: readonly number[];
}>;

export abstract class CrashesStore {
  /** `null`, если падений не было или файл испорчен. */
  public abstract load(): LinkCrashes | null;
  public abstract save(crashes: LinkCrashes): void;
}
