type Checked = Readonly<{
  check: () => void;
  start: () => void;
  stop: () => void;
}>;

/**
 * A phone in the background and a change of the network break a link without a
 * word, so asks at these moments. Returns a function that stops watching.
 */
export const watchPage = (link: Checked): (() => void) => {
  const watching = new AbortController();
  const { signal } = watching;
  const check = () => {
    if (document.visibilityState === 'visible') link.check();
  };

  document.addEventListener('visibilitychange', check, { signal });
  window.addEventListener('online', check, { signal });
  window.addEventListener('focus', check, { signal });
  const network = (navigator as { connection?: EventTarget }).connection;
  network?.addEventListener('change', check, { signal });
  // Tells the machine at once instead of leaving it to wait for silence.
  window.addEventListener('pagehide', () => link.stop(), { signal });
  // The browser may bring the same page back.
  window.addEventListener(
    'pageshow',
    ({ persisted }) => persisted && link.start(),
    { signal },
  );
  return () => watching.abort();
};
