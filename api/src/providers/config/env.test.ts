import { describe, expect, it } from 'vitest'
import { parseEnv } from './env'

const baseEnv = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://localhost/test',
  AWS_PUBLIC_BUCKET: 'public',
  AWS_PRIVATE_BUCKET: 'private',
  API_SECRET: 'unused-test-value',
  JWT_SECRET: 'unused-test-value',
  MAIL_HOST: '',
  MAIL_USER: '',
  MAIL_PASS: '',
}

const appEnv = {
  ENV_SCOPE: 'production',
  GITHUB_APP_ENABLED: 'true',
  GITHUB_APP_ID: '123',
  GITHUB_APP_CLIENT_ID: 'unused-test-value',
  GITHUB_APP_CLIENT_SECRET: 'unused-test-value',
  GITHUB_APP_PRIVATE_KEY: 'unused-test-value',
  GITHUB_APP_WEBHOOK_SECRET: 'unused-test-value',
  GITHUB_APP_INSTALLATION_ID: '9007199254740999',
  GITHUB_APP_CALLBACK_URL: 'https://api.example.com/auth/github/callback',
}

describe('parseEnv GitHub App configuration', () => {
  it('accepts complete production configuration and preserves the installation ID as a string', () => {
    expect(parseEnv({ ...baseEnv, ...appEnv })).toMatchObject({
      success: true,
      data: {
        GITHUB_APP_ENABLED: true,
        GITHUB_APP_INSTALLATION_ID: '9007199254740999',
      },
    })
  })

  it('rejects explicitly disabled production configuration', () => {
    expect(parseEnv({ ...baseEnv, ...appEnv, GITHUB_APP_ENABLED: 'false' }).success).toBe(false)
  })

  it('rejects production configuration with a missing secret', () => {
    expect(parseEnv({ ...baseEnv, ...appEnv, GITHUB_APP_CLIENT_SECRET: undefined }).success).toBe(
      false,
    )
  })

  it.each(['local', 'test'])(
    'accepts explicit disablement without a legacy token in %s',
    (scope) => {
      expect(parseEnv({ ...baseEnv, ENV_SCOPE: scope, GITHUB_APP_ENABLED: 'false' })).toMatchObject(
        { success: true, data: { GITHUB_APP_ENABLED: false } },
      )
    },
  )

  it.each(['local', 'test'])('rejects enablement in %s', (scope) => {
    expect(parseEnv({ ...baseEnv, ...appEnv, ENV_SCOPE: scope }).success).toBe(false)
  })

  it.each(['local', 'test', 'production'])(
    'requires an explicit integration flag in %s',
    (scope) => {
      expect(parseEnv({ ...baseEnv, ENV_SCOPE: scope }).success).toBe(false)
    },
  )
})
