import { useEffect, useEffectEvent, useState } from 'react';

import { usePlatform, type DockWindowApi } from '@murr/platform';

import {
  captureScreen,
  decodeScreenshot,
  screenCaptureSupported,
  type ScreenFrame,
} from './capture-screen';

const CHAT_CLOSING_MS = 500;

type ScreenAsk = { agentId: string; frame: ScreenFrame };

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const isDenied = (error: unknown) =>
  error instanceof DOMException && error.name === 'NotAllowedError';

export const useScreenAsk = (overlay: DockWindowApi | undefined) => {
  const platform = usePlatform();
  const [ask, setAsk] = useState<ScreenAsk | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [failed, setFailed] = useState(false);

  const capture = async (): Promise<ScreenFrame> => {
    if (!overlay) {
      const frame = await captureScreen(platform, wait(CHAT_CLOSING_MS));
      // The picture of a screen looks real only at the size of the screen.
      if (frame.wholeScreen)
        await document.documentElement.requestFullscreen().catch(() => {});
      return frame;
    }
    await wait(CHAT_CLOSING_MS);
    const { url, wholeScreen } = await overlay.startScreenAsk();
    return { image: await decodeScreenshot(url), wholeScreen };
  };

  const start = async (agentId: string) => {
    if (ask || capturing) return;
    setCapturing(true);
    setFailed(false);
    try {
      setAsk({ agentId, frame: await capture() });
    } catch (error) {
      overlay?.endScreenAsk();
      // The user closed the browser's picker.
      setFailed(!isDenied(error));
    } finally {
      setCapturing(false);
    }
  };

  const finish = () => {
    if (!ask) return;
    setAsk(null);
    ask.frame.image.close();
    overlay?.endScreenAsk();
    if (document.fullscreenElement) void document.exitFullscreen();
  };

  const finishOutsideFullscreen = useEffectEvent(() => {
    if (!document.fullscreenElement) finish();
  });
  useEffect(() => {
    const listener = () => finishOutsideFullscreen();
    document.addEventListener('fullscreenchange', listener);
    return () => document.removeEventListener('fullscreenchange', listener);
  }, []);

  return {
    ask,
    failed,
    dismissFailure: () => setFailed(false),
    start: screenCaptureSupported(platform) ? start : undefined,
    finish,
  };
};
