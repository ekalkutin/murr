import { defineConfig, type UserConfig } from 'electron-vite';

// Nx runs apps/web separately, so only these two configs are required here.
type DesktopConfig = Required<Pick<UserConfig, 'main' | 'preload'>>;

export default defineConfig({
  main: {
    build: { lib: { entry: 'src/main.ts', formats: ['es'] } },
  },
  preload: {
    // Sandboxed preload scripts cannot use ESM imports.
    build: { lib: { entry: 'src/preload.ts', formats: ['cjs'] } },
  },
} satisfies DesktopConfig);
