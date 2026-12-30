import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, normalizePath } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const icons = normalizePath(
  fileURLToPath(import.meta.resolve('@murr/ui/brand/icons/*')),
);

export default defineConfig({
  server: { port: 5173, strictPort: true },
  plugins: [
    react(),
    tailwindcss(),
    viteStaticCopy({
      targets: [{ src: icons, dest: '.', rename: { stripBase: true } }],
    }),
  ],
  build: { outDir: 'build' },
});
