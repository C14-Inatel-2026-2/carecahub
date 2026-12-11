import { constants, createPrivateKey, sign } from 'node:crypto'
import { config } from 'dotenv'
import z from 'zod'
import { GITHUB_CALLBACK_PATH } from '@/infra/github-callback-path'

if (process.env.NODE_ENV === 'test') {
  config({ path: '.env.test', quiet: true })
} else {
  config({ quiet: true })
}

const requiredAppSettings = [
  'GITHUB_APP_ID',
  'GITHUB_APP_CLIENT_ID',
  'GITHUB_APP_CLIENT_SECRET',
  'GITHUB_APP_PRIVATE_KEY',
  'GITHUB_APP_WEBHOOK_SECRET',
  'GITHUB_APP_INSTALLATION_ID',
  'GITHUB_APP_CALLBACK_URL',
] as const

const githubId = z.string().regex(/^[1-9][0-9]*$/)
const appCredential = z.string().trim().min(1)
const appPrivateKey = z.string().transform((value) => value.replace(/\\r\\n|\\n/g, '\n').trim())

function canSignWithRsaPrivateKey(pem: string): boolean {
  try {
    const key = createPrivateKey(pem)
    if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048)
      return false

    sign('RSA-SHA256', Buffer.alloc(0), { key, padding: constants.RSA_PKCS1_PADDING })
    return true
  } catch {
    return false
  }
}

const envSchema = z
  .object({
    // Server
    NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
    ENV_SCOPE: z.enum(['local', 'development', 'test', 'production']).default('local'),
    PORT: z.coerce.number().default(3030),
    DOMAIN_URL: z.string().optional(),
    WEB_URL: z.string().default('http://localhost:5173'),
    API_URL: z.string().default('http://localhost:3030'),
    LOCAL_UPLOAD_DIR: z.string().default('uploads'),

    // Storage
    DATABASE_URL: z.string(),
    CACHE_ADDR: z.string().default('redis://localhost:6379'),

    // AWS
    AWS_REGION: z.string().default('us-east-1'),
    AWS_PUBLIC_BUCKET: z.string(),
    AWS_PRIVATE_BUCKET: z.string(),
    AWS_S3_ENDPOINT: z.url().optional(),
    AWS_PUBLIC_BUCKET_URL: z.url().optional(),
    AWS_ACCESS_KEY_ID: z.string().optional(),
    AWS_SECRET_ACCESS_KEY: z.string().optional(),

    // Security
    API_SECRET: z.string(),
    JWT_SECRET: z.string(),

    // Mail
    MAIL_ENABLED: z.stringbool().default(false),
    MAIL_HOST: z.string(),
    MAIL_PORT: z.coerce.number().default(587),
    MAIL_USER: z.string(),
    MAIL_PASS: z.string(),
    MAIL_FROM: z.string().optional(),

    // GitHub
    GITHUB_BASE_URL: z.string().default('https://api.github.com'),
    GITHUB_TIMEOUT: z.coerce.number().default(5000),
    GITHUB_APP_ENABLED: z.stringbool({ truthy: ['true'], falsy: ['false'] }),
    GITHUB_APP_ID: githubId.optional(),
    GITHUB_APP_CLIENT_ID: appCredential.optional(),
    GITHUB_APP_CLIENT_SECRET: appCredential.optional(),
    GITHUB_APP_PRIVATE_KEY: appPrivateKey.optional(),
    GITHUB_APP_WEBHOOK_SECRET: appCredential.optional(),
    GITHUB_APP_INSTALLATION_ID: githubId.optional(),
    GITHUB_APP_CALLBACK_URL: z.url({ protocol: /^https?$/ }).optional(),
  })
  .superRefine((settings, ctx) => {
    const { ENV_SCOPE: scope, GITHUB_APP_ENABLED: enabled } = settings

    if (scope === 'production' && !enabled) {
      ctx.addIssue({
        code: 'custom',
        path: ['GITHUB_APP_ENABLED'],
        message: 'Must be true in production',
      })
    }

    if ((scope === 'local' || scope === 'test') && enabled) {
      ctx.addIssue({
        code: 'custom',
        path: ['GITHUB_APP_ENABLED'],
        message: 'Must be false in local and test scopes',
      })
    }

    if (enabled) {
      for (const setting of requiredAppSettings) {
        if (settings[setting] === undefined) {
          ctx.addIssue({
            code: 'custom',
            path: [setting],
            message: 'Required when the GitHub App is enabled',
          })
        }
      }

      if (scope === 'production' && settings.GITHUB_APP_CALLBACK_URL !== undefined) {
        const api = URL.parse(settings.API_URL)
        if (
          api?.protocol !== 'https:' ||
          api.username ||
          api.password ||
          api.search ||
          api.hash ||
          settings.GITHUB_APP_CALLBACK_URL !==
            `${api.href.replace(/\/+$/, '')}${GITHUB_CALLBACK_PATH}`
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['GITHUB_APP_CALLBACK_URL'],
            message: 'Must match the HTTPS GitHub callback on API_URL',
          })
        }
      }

      const privateKey = settings.GITHUB_APP_PRIVATE_KEY
      if (privateKey !== undefined && !canSignWithRsaPrivateKey(privateKey)) {
        ctx.addIssue({
          code: 'custom',
          path: ['GITHUB_APP_PRIVATE_KEY'],
          message: 'Must be a valid RSA private key in PEM format with at least 2048 bits',
        })
      }
    }
  })

export function parseEnv(input: unknown) {
  return envSchema.safeParse(input)
}

const mockEnv: z.infer<typeof envSchema> = {
  // Server
  NODE_ENV: 'test',
  ENV_SCOPE: 'test',
  PORT: 3030,
  DOMAIN_URL: 'http://localhost:3030',
  WEB_URL: 'http://localhost:5173',
  API_URL: 'http://localhost:3030',
  LOCAL_UPLOAD_DIR: 'uploads',

  // Storage
  DATABASE_URL: 'postgres://user:password@localhost:5432/db',
  CACHE_ADDR: 'redis://localhost:6379',

  // AWS
  AWS_REGION: 'us-east-1',
  AWS_PUBLIC_BUCKET: 'my-bucket',
  AWS_PRIVATE_BUCKET: 'my-private-bucket',
  AWS_ACCESS_KEY_ID: 'access-key-id',
  AWS_SECRET_ACCESS_KEY: 'secret-access-key',

  // Security
  API_SECRET: 'api-secret',
  JWT_SECRET: 'jwt-secret',

  // Mail
  MAIL_ENABLED: false,
  MAIL_HOST: 'smtp.example.com',
  MAIL_PORT: 587,
  MAIL_USER: 'user@example.com',
  MAIL_PASS: 'password',
  MAIL_FROM: 'Admin Example <admin@example.com>',

  // GitHub
  GITHUB_BASE_URL: 'https://api.github.com',
  GITHUB_TIMEOUT: 5000,
  GITHUB_APP_ENABLED: false,
}

const _env = parseEnv(process.env)

if (!_env.success && process.env.NODE_ENV !== 'test') {
  console.error('🚧 Invalid environment variables', _env.error.format())

  process.exit(1)
}

// biome-ignore lint/style/noNonNullAssertion: if undefined will exit
export const env = process.env.NODE_ENV === 'test' ? mockEnv : _env.data!
