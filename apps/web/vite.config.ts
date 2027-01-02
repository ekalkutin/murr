import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, normalizePath } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const icons = normalizePath(
  fileURLToPath(import.meta.resolve('@murr/ui/brand/icons/*')),
);

// CI sets it for release builds, see src/app/build-env.d.ts.
process.env.VITE_APP_VERSION ||= 'dev';

export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: 'http://localhost:3000', ws: true } },
  },
  plugins: [
    react(),
    tailwindcss(),
    viteStaticCopy({
      targets: [{ src: icons, dest: '.', rename: { stripBase: true } }],
    }),
  ],
  // Licenses of the packages in the build require their text to come with it.
  build: { outDir: 'build', license: { fileName: 'licenses.md' } },
});
