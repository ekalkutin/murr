import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Кому верить в `X-Forwarded-For`, через запятую. По умолчанию — частным сетям. */
  TRUSTED_PROXIES: z.string().default('loopback, linklocal, uniquelocal'),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.coerce.number().int().positive().default(2_592_000),
});

export type Env = z.infer<typeof envSchema>;
