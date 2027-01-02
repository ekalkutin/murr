type Pattern = readonly [name: string, pattern: RegExp];

/** По порядку: Chromium-браузеры называют себя ещё и Chrome, а он — Safari. */
const browsers: readonly Pattern[] = [
  ['Murr', /\bElectron\//],
  ['Edge', /\bEdg(?:e|A|iOS)?\//],
  ['Opera', /\b(?:OPR|OPT|OPiOS)\//],
  ['Yandex Browser', /\bYaBrowser\//],
  ['Samsung Internet', /\bSamsungBrowser\//],
  ['Firefox', /\b(?:Firefox|FxiOS)\//],
  ['Chrome', /\b(?:Chrome|CriOS)\//],
  ['Safari', /\bVersion\/[\d.]+.*\bSafari\//],
];

const systems: readonly Pattern[] = [
  ['iPhone', /\biPhone\b/],
  ['iPad', /\biPad\b/],
  ['Android', /\bAndroid\b/],
  ['Windows', /\bWindows\b/],
  ['ChromeOS', /\bCrOS\b/],
  ['macOS', /\bMac OS X\b/],
  ['Linux', /\bLinux\b/],
];

const find = (patterns: readonly Pattern[], userAgent: string) =>
  patterns.find(([, pattern]) => pattern.test(userAgent))?.[0] ?? null;

/** Как назвать устройство на экране. Сам User-Agent не храним. */
export class ClientName {
  constructor(
    readonly browser: string | null,
    readonly system: string | null,
  ) {}

  public static fromUserAgent(userAgent: string = ''): ClientName {
    return new ClientName(find(browsers, userAgent), find(systems, userAgent));
  }
}
