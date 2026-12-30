// Run before the first paint. next-themes takes over when React mounts.
(() => {
  const root = document.documentElement;
  try {
    const theme = localStorage.getItem('murr-theme');
    const light =
      theme === 'light' ||
      (theme === 'system' &&
        matchMedia('(prefers-color-scheme: light)').matches);
    root.classList.toggle('dark', !light);
    root.classList.toggle('light', light);
  } catch {
    // Keep the default dark theme if storage is unavailable.
  }
})();
