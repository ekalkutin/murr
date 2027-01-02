import { FAILURES, type Failure, type PageReport } from './shared.ts';

const TEXT_LIMIT = 300;
const LIST_LIMIT = 30;

// The report comes from the page and ends up in the terminal and in a file.
const text = (value: unknown) =>
  typeof value === 'string'
    ? value.replace(/\p{C}/gu, ' ').slice(0, TEXT_LIMIT)
    : undefined;

const number = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const list = (value: unknown) =>
  Array.isArray(value)
    ? value.slice(0, LIST_LIMIT).flatMap((item) => text(item) ?? [])
    : [];

/** Keeps only the known fields of the expected types. */
export const parseReport = (value: unknown): PageReport => {
  if (typeof value !== 'object' || value === null)
    throw new Error('Непонятный отчёт');
  const report = value as Record<keyof PageReport, unknown>;
  const roundTrip = (report.roundTripMs ?? {}) as Record<string, unknown>;
  const median = number(roundTrip.median);
  const worst = number(roundTrip.worst);
  const isKnown = FAILURES.includes(report.failure as Failure);
  return {
    isConnected: report.isConnected === true,
    failure: isKnown
      ? (report.failure as Failure)
      : report.failure === undefined
        ? undefined
        : 'unknown',
    detail: text(report.detail),
    connectMs: number(report.connectMs),
    roundTripMs:
      median !== undefined && worst !== undefined
        ? { median, worst }
        : undefined,
    downloadMbps: number(report.downloadMbps),
    uploadMbps: number(report.uploadMbps),
    localCandidates: list(report.localCandidates),
    wifiCandidates: list(report.wifiCandidates),
    selectedPair: text(report.selectedPair),
    stunErrors: list(report.stunErrors),
    browser: text(report.browser) ?? '',
    pressedAt: number(report.pressedAt),
    openedAt: number(report.openedAt),
    endedAt: number(report.endedAt),
  };
};
