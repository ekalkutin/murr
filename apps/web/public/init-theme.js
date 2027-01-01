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

  // Matches --sidebar in tokens.css, which is not loaded yet.
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const syncThemeColor = () => {
    themeColor.content = root.classList.contains('light')
      ? '#e8e8eb'
      : '#0d0d0d';
  };
  syncThemeColor();
  new MutationObserver(syncThemeColor).observe(root, {
    attributeFilter: ['class'],
  });
})();
