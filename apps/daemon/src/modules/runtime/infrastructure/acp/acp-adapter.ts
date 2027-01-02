export type NpmPackage = Readonly<{
  name: string;
  version: string;
  /** В base64, в npm это `dist.integrity`. */
  sha512: string;
}>;

export type AcpAdapter = Readonly<{
  minimumCliVersion: string;
  package: NpmPackage;
  /** Все пакеты, которые адаптер загружает, включая зависимости зависимостей. */
  dependencies: readonly NpmPackage[];
}>;
