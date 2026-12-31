import { QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createBrowserRouter,
  createMemoryRouter,
  RouterProvider,
} from 'react-router';

import { createPlatform, PlatformKind, PlatformProvider } from '@murr/platform';
import { TooltipProvider } from '@murr/ui/primitives/tooltip';
import { Theme } from '@murr/ui/theme';

import { UpdateNotification } from '../features/app-update';
import { queryClient } from '../shared/api';

import { LanguageProvider } from './i18n/language-provider';
import { PageLoader } from './routing/page-loader';
import { routes } from './routing/routes';

import './styles.css';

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
      <TooltipProvider>
        <PlatformProvider value={platform}>
          <QueryClientProvider client={queryClient}>
            <LanguageProvider>
              <Suspense fallback={<PageLoader />}>
                <RouterProvider router={router} />
              </Suspense>
              <UpdateNotification />
            </LanguageProvider>
          </QueryClientProvider>
        </PlatformProvider>
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
);
