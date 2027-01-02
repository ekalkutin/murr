const STORAGE_KEY = 'murr:chat-panel-width';

export const PanelWidth = { Default: 420, Min: 320 } as const;

export const readPanelWidth = (): number => {
  try {
    const width = Number(localStorage.getItem(STORAGE_KEY));
    return width >= PanelWidth.Min ? width : PanelWidth.Default;
  } catch {
    return PanelWidth.Default;
  }
};

export const writePanelWidth = (width: number): void => {
  try {
    localStorage.setItem(STORAGE_KEY, String(Math.round(width)));
  } catch {
    // Without storage the width lasts until the panel is closed.
  }
};
