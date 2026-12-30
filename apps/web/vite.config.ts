import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: fileURLToPath(
    new URL('.', import.meta.resolve('@murr/ui/brand/icons/favicon.ico')),
  ),
  plugins: [react(), tailwindcss()],
  build: { outDir: 'build' },
});
