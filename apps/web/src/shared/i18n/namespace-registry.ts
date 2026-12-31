import type { i18n, ResourceLanguage } from 'i18next';

export const locales = ['ru', 'en'] as const;
export type Locale = (typeof locales)[number];

type Loader = () => Promise<{ default: ResourceLanguage }>;
type NamespaceLoaders = Record<Locale, Loader>;
export type NamespaceRegistry = Record<string, NamespaceLoaders>;

export type InferMessages<T extends NamespaceRegistry> = {
  [N in keyof T]: Awaited<ReturnType<T[N]['en']>>['default'];
};

export const createNamespaceLoader = <N extends string>(
  instance: i18n,
  registry: Record<N, NamespaceLoaders>,
) => {
  // React's use() needs the same promise across Suspense retries. A rejected
  // one stays too, otherwise every retry would start a new request.
  const pending = new Map<string, Promise<void>>();
  return (name: N, locale: Locale) => {
    const key = `${name}:${locale}`;
    const cached = pending.get(key);
    if (cached) return cached;

    const loaders = registry[name];
    const request = loaders[locale]()
      .catch((error) => {
        if (locale === 'en') throw error;
        return loaders.en();
      })
      .then(({ default: messages }) => {
        instance.addResourceBundle(locale, name, messages);
      });
    pending.set(key, request);
    return request;
  };
};
