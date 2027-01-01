import {
  BrowserWindow,
  desktopCapturer,
  ipcMain,
  screen,
  type Display,
  type NativeImage,
} from 'electron';

import type { Screenshot } from '@murr/platform/contracts';

import { CAPTURE_SCREEN_CHANNEL } from '../ipc';

const JPEG_QUALITY = 92;
const SAMPLE_WIDTH = 64;
const BYTES_PER_PIXEL = 4;

const toUrl = (image: NativeImage) =>
  `data:image/jpeg;base64,${image.toJPEG(JPEG_QUALITY).toString('base64')}`;

const isBlank = (image: NativeImage) => {
  if (image.isEmpty()) return true;
  const pixels = image.resize({ width: SAMPLE_WIDTH }).toBitmap();
  return pixels.every(
    (value, index) => value === pixels[index % BYTES_PER_PIXEL],
  );
};

const captureDisplay = async ({ id, size, scaleFactor }: Display) => {
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(size.width * scaleFactor),
      height: Math.round(size.height * scaleFactor),
    },
  });
  const source =
    sources.find(({ display_id }) => display_id === String(id)) ?? sources[0];
  return source?.thumbnail;
};

/** WSL gives a black screen, so the app window is captured there instead. */
export const captureScreen = async (
  display: Display,
  appWindow: BrowserWindow,
): Promise<Screenshot> => {
  const image = await captureDisplay(display);
  if (image && !isBlank(image)) return { url: toUrl(image), wholeScreen: true };
  return {
    url: toUrl(await appWindow.webContents.capturePage()),
    wholeScreen: false,
  };
};

export const startScreenCapture = () => {
  ipcMain.handle(CAPTURE_SCREEN_CHANNEL, ({ sender }) => {
    const window = BrowserWindow.fromWebContents(sender);
    if (!window) throw new Error('The window is closed');
    return captureScreen(screen.getDisplayMatching(window.getBounds()), window);
  });
};
