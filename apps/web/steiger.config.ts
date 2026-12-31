import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // The rule targets vague names, but this is the usual Redux one.
    files: ['./src/app/store.ts'],
    rules: { 'fsd/segments-by-purpose': 'off' },
  },
]);
