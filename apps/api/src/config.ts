import { z } from 'zod';
import { DEFAULT_FEES, type FeeConfig } from '@charger/core';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  PUBLIC_WEB_URL: z.string().url().default('http://localhost:3000'),
  PUBLIC_API_URL: z.string().url().default('http://localhost:4000'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string(),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().default(30),
  PAYMENT_PROVIDER: z.enum(['mock', 'dpayments']).default('mock'),
  DPAYMENTS_API_URL: z.string().optional(),
  DPAYMENTS_API_KEY: z.string().optional(),
  DPAYMENTS_WEBHOOK_SECRET: z.string().optional(),
  FEE_HOST_COMMISSION_BPS: z.coerce.number().default(DEFAULT_FEES.hostCommissionBps),
  FEE_DRIVER_SERVICE_BPS: z.coerce.number().default(DEFAULT_FEES.driverServiceBps),
  FEE_DRIVER_SERVICE_MIN_PENCE: z.coerce.number().default(DEFAULT_FEES.driverServiceMinPence),
  GOOGLE_MAPS_SERVER_KEY: z.string().optional(),
  DVLA_VES_API_KEY: z.string().optional(),
  VEHICLE_DATA_API_KEY: z.string().optional(),
  GOOGLE_VISION_API_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('EVShare <hello@example.com>'),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM: z.string().optional(),
  EXPO_ACCESS_TOKEN: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().default('charger-uploads'),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_PUBLIC_URL: z.string().optional(),
  ENODE_CLIENT_ID: z.string().optional(),
  ENODE_CLIENT_SECRET: z.string().optional(),
  ENODE_API_URL: z.string().default('https://enode-api.production.enode.io'),
  SENTRY_DSN: z.string().optional(),
  OCM_API_KEY: z.string().optional(),
  /** Hosts must verify a phone number before a charger goes live. Off until SMS sending is fully set up. */
  REQUIRE_HOST_PHONE: z.enum(['on', 'off']).default('off'),
  PUBLIC_CHARGERS_IMPORT: z.enum(['on', 'off']).default('on'),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
      throw new Error(`Invalid environment variables:\n${issues}`);
    }
    cached = parsed.data;
  }
  return cached;
}

export function feeConfig(): FeeConfig {
  const e = env();
  return {
    hostCommissionBps: e.FEE_HOST_COMMISSION_BPS,
    driverServiceBps: e.FEE_DRIVER_SERVICE_BPS,
    driverServiceMinPence: e.FEE_DRIVER_SERVICE_MIN_PENCE,
    vatBps: DEFAULT_FEES.vatBps,
  };
}
