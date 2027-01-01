import { defineConfig } from 'rolldown';

/** Nest загружает их только при использовании, daemon они не нужны. */
const OPTIONAL_PACKAGES = [
  /^@nestjs\/microservices(\/|$)/,
  /^@nestjs\/platform-/,
  'class-transformer',
  'class-validator',
];

export default defineConfig({
  input: 'src/murr.ts',
  platform: 'node',
  tsconfig: 'tsconfig.json',
  external: OPTIONAL_PACKAGES,
  transform: {
    define: {
      'process.env.MURR_VERSION': JSON.stringify(
        process.env.MURR_VERSION || 'dev',
      ),
    },
  },
  output: { file: 'build/murr.js', codeSplitting: false },
});
