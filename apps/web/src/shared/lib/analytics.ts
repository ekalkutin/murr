import { createPlatform, PlatformKind } from '@murr/platform';

const website = 'bdd0dbdc-e761-4799-957a-15a34dd3bd0a';

type SignInEvent =
  'sign_in_form_shown' | 'sign_in_started' | 'sign_in_submitted';

export const trackSignIn = async (name?: SignInEvent): Promise<void> => {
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
        url: '/sign-in',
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
