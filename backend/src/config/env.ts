import { resolve } from 'node:path';
import { z } from 'zod';

// Node 22: carga backend/.env si existe (en Render/CI se usan variables reales).
try {
  process.loadEnvFile();
} catch {
  // .env opcional
}

const rawSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria.'),
  APP_ORIGINS: z.string().default('http://localhost:4321'),
  COOKIE_SECRET: z.string().min(32, 'COOKIE_SECRET debe tener al menos 32 caracteres.'),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().max(24 * 30).default(12),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().max(20).default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().positive().max(24 * 60).default(15),
  TRUST_PROXY: z.string().default('false'),
  MEDIA_DIR: z.string().default('./uploads'),
  MEDIA_MAX_MB: z.coerce.number().int().positive().max(20).default(8),
  /** JSON (o base64) de la cuenta de servicio de Google. Opcional. */
  GOOGLE_SERVICE_ACCOUNT_JSON: z.string().optional(),
});

const parsed = rawSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  console.error(`Configuracion invalida:\n${issues}\n\nRevisa backend/.env (hay un .env.example).`);
  process.exit(1);
}

const raw = parsed.data;
const isProd = raw.NODE_ENV === 'production';
const sessionTtlMs = raw.SESSION_TTL_HOURS * 60 * 60 * 1000;

export const config = {
  env: raw.NODE_ENV,
  isProd,
  port: raw.PORT,
  databaseUrl: raw.DATABASE_URL,
  trustProxy: raw.TRUST_PROXY === 'true',
  allowedOrigins: raw.APP_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  cookie: {
    // `__Host-` exige Secure + Path=/ y evita que un subdominio lo sobrescriba.
    name: isProd ? '__Host-specimg_session' : 'specimg_session',
    secure: isProd,
    sameSite: 'lax' as const,
    path: '/',
    maxAgeMs: sessionTtlMs,
  },
  session: { ttlMs: sessionTtlMs },
  login: {
    maxAttempts: raw.LOGIN_MAX_ATTEMPTS,
    lockMs: raw.LOGIN_LOCK_MINUTES * 60 * 1000,
  },
  media: {
    dir: resolve(raw.MEDIA_DIR),
    maxBytes: raw.MEDIA_MAX_MB * 1024 * 1024,
  },
  drive: {
    credentials: raw.GOOGLE_SERVICE_ACCOUNT_JSON,
  },
} as const;

export type AppConfig = typeof config;
