import { z } from 'zod';

// Zod probes `Function()` when a schema is created, which violates the CSP in
// Electron. Import this module before any schema.
z.config({ jitless: true });
