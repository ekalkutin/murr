import { DEFAULT_SERVER_URL } from '@murr/contracts/server/address';
import { createPlatform, PlatformKind } from '@murr/platform';

import type { Route } from '../config';

import type { AnalyticsEvent } from './events';

const website = 'bdd0dbdc-e761-4799-957a-15a34dd3bd0a';

export const trackPageView = (page: Route) => send(page);

export const track = (event: AnalyticsEvent, page: Route) => send(page, event);

const send = async (url: Route, name?: AnalyticsEvent): Promise<void> => {
  if (!import.meta.env.PROD || navigator.doNotTrack === '1') return;

  const client = createPlatform();
  const desktop = client.kind === PlatformKind.Desktop;
  if (
    desktop
      ? location.protocol !== 'app:' || location.host !== 'murr'
      : location.origin !== DEFAULT_SERVER_URL
  )
    return;

  // Umami counts an event without a name as a page view.
  await fetch('https://analytics.kalkutin.dev/api/send', {
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'event',
      payload: {
        website,
        hostname: new URL(DEFAULT_SERVER_URL).hostname,
        url,
        name,
        data: {
          platform: desktop ? 'desktop' : 'web',
          version: import.meta.env.VITE_APP_VERSION,
        },
      },
    }),
  }).catch(() => {
    // Analytics can be blocked or offline.
  });
};
