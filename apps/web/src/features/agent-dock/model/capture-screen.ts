import { PlatformKind, type Platform } from '@murr/platform';

export type ScreenFrame = { image: ImageBitmap; wholeScreen: boolean };

/** Chrome leaves the current tab out of the picker without this option. */
type CaptureOptions = DisplayMediaStreamOptions & {
  selfBrowserSurface: 'include';
};

export const screenCaptureSupported = (platform: Platform) =>
  platform.kind === PlatformKind.Desktop ||
  Boolean(
    navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices,
  );

export const decodeScreenshot = async (url: string): Promise<ImageBitmap> => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return createImageBitmap(image);
};

const captureFromBrowser = async (
  dockClosed: Promise<void>,
): Promise<ScreenFrame> => {
  const options: CaptureOptions = {
    video: true,
    selfBrowserSurface: 'include',
  };
  const stream = await navigator.mediaDevices.getDisplayMedia(options);
  try {
    await dockClosed;
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface;
    return {
      image: await createImageBitmap(video),
      wholeScreen: surface === 'monitor',
    };
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
};

/** Waits until the dock is closed so that the chat stays out of the picture. */
export const captureScreen = async (
  platform: Platform,
  dockClosed: Promise<void>,
): Promise<ScreenFrame> => {
  if (platform.kind === PlatformKind.Browser)
    return captureFromBrowser(dockClosed);
  await dockClosed;
  const { url, wholeScreen } = await platform.captureScreen();
  return { image: await decodeScreenshot(url), wholeScreen };
};
