import { ThemeProvider } from 'next-themes';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createBrowserRouter,
  createMemoryRouter,
  RouterProvider,
} from 'react-router';

import { createPlatform, PlatformKind, PlatformProvider } from '@murr/platform';
import { TooltipProvider } from '@murr/ui/primitives/tooltip';
import { Theme } from '@murr/ui/theme';

import { routes } from './routes';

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
          <RouterProvider router={router} />
        </PlatformProvider>
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
);
