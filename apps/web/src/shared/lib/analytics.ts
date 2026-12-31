import { createPlatform, PlatformKind } from '@murr/platform';

import { version } from '../../../package.json';

const website = 'bdd0dbdc-e761-4799-957a-15a34dd3bd0a';

type LoginEvent = 'login_form_shown' | 'login_started' | 'login_submitted';

export const trackLogin = async (name?: LoginEvent): Promise<void> => {
  if (!import.meta.env.PROD || navigator.doNotTrack === '1') return;

  const client = createPlatform();
  const desktop = client.kind === PlatformKind.Desktop;
  if (
    desktop
      ? location.protocol !== 'app:' || location.host !== 'murr'
      : location.origin !== 'https://app.murr.run'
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
        hostname: 'app.murr.run',
        url: '/login',
        name,
        data: {
          platform: desktop ? 'desktop' : 'web',
          version: desktop ? client.version : version,
        },
      },
    }),
  }).catch(() => {
    // Analytics can be blocked or offline.
  });
};
