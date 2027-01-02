import './configure-zod';

import { ThemeProvider } from 'next-themes';
import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider as StoreProvider } from 'react-redux';
import {
  createBrowserRouter,
  createMemoryRouter,
  RouterProvider,
} from 'react-router';

import { createPlatform, PlatformKind, PlatformProvider } from '@murr/platform';
import { TooltipProvider } from '@murr/ui/primitives/tooltip';
import { Theme } from '@murr/ui/theme';

import { UpdateNotification } from '../features/app-update';
import { captureMcpReturn } from '../pages/chats';

import { LanguageProvider } from './i18n/language-provider';
import { PageLoader } from './routing/page-loader';
import { routes } from './routing/routes';
import { store } from './store';

import './styles.css';

captureMcpReturn();

const platform = createPlatform();
const router =
  platform.kind === PlatformKind.Desktop
    ? createMemoryRouter(routes)
    : createBrowserRouter(routes);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider
      attribute='class'
      defaultTheme={Theme.Dark}
      storageKey='murr-theme'
    >
      <TooltipProvider delay={150}>
        <PlatformProvider value={platform}>
          <StoreProvider store={store}>
            <LanguageProvider>
              <Suspense fallback={<PageLoader />}>
                <RouterProvider router={router} />
              </Suspense>
              <UpdateNotification />
            </LanguageProvider>
          </StoreProvider>
        </PlatformProvider>
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
);
