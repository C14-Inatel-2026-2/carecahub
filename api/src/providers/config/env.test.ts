import { createPrivateKey, generateKeyPairSync } from 'node:crypto'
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

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
})

const appEnv = {
  ENV_SCOPE: 'production',
  GITHUB_APP_ENABLED: 'true',
  API_URL: 'https://api.example.com',
  GITHUB_APP_ID: '123',
  GITHUB_APP_CLIENT_ID: 'unused-test-value',
  GITHUB_APP_CLIENT_SECRET: 'unused-test-value',
  GITHUB_APP_PRIVATE_KEY: privateKey,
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

  it('rejects a 1024-bit RSA key that Node crypto can sign with but JwtService rejects', () => {
    const weakKey = generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey.export({
      type: 'pkcs8',
      format: 'pem',
    })
    expect(parseEnv({ ...baseEnv, ...appEnv, GITHUB_APP_PRIVATE_KEY: weakKey }).success).toBe(false)
  })

  it.each([
    'http://api.example.com/auth/github/callback',
    'https://web.example.com/auth/github/callback',
    'https://api.example.com/other',
    'https://api.example.com/auth/github/callback?next=example',
    'https://api.example.com/auth/github/callback#fragment',
    'https://user@api.example.com/auth/github/callback',
  ])('rejects an unexpected production callback %s', (callback) => {
    expect(parseEnv({ ...baseEnv, ...appEnv, GITHUB_APP_CALLBACK_URL: callback }).success).toBe(
      false,
    )
  })

  it('rejects explicitly disabled production configuration', () => {
    expect(parseEnv({ ...baseEnv, ...appEnv, GITHUB_APP_ENABLED: 'false' }).success).toBe(false)
  })

  it('rejects production configuration with a missing secret', () => {
    expect(parseEnv({ ...baseEnv, ...appEnv, GITHUB_APP_CLIENT_SECRET: undefined }).success).toBe(
      false,
    )
  })

  it('normalizes escaped PEM newlines before accepting the private key', () => {
    const result = parseEnv({
      ...baseEnv,
      ...appEnv,
      GITHUB_APP_PRIVATE_KEY: privateKey.replaceAll('\n', '\\n'),
    })

    expect(result.success && result.data.GITHUB_APP_PRIVATE_KEY === privateKey.trim()).toBe(true)
  })

  it('rejects malformed private key material with a fixed validation message', () => {
    const result = parseEnv({
      ...baseEnv,
      ...appEnv,
      GITHUB_APP_PRIVATE_KEY: 'malformed-test-key',
    })

    expect(result.success ? null : result.error.format().GITHUB_APP_PRIVATE_KEY?._errors).toEqual([
      'Must be a valid RSA private key in PEM format with at least 2048 bits',
    ])
  })

  it('rejects a private key from another signing algorithm', () => {
    const { privateKey: ecPrivateKey } = generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    })

    expect(parseEnv({ ...baseEnv, ...appEnv, GITHUB_APP_PRIVATE_KEY: ecPrivateKey }).success).toBe(
      false,
    )
  })

  it('rejects an RSA private key whose modulus cannot sign a SHA-256 digest', () => {
    // This textbook RSA key uses primes 61 and 53, so it parses with a 12-bit modulus.
    const undersizedKey = createPrivateKey({
      format: 'jwk',
      key: {
        kty: 'RSA',
        n: 'DKE',
        e: 'EQ',
        d: 'CsE',
        p: 'PQ',
        q: 'NQ',
        dp: 'NQ',
        dq: 'MQ',
        qi: 'Jg',
      },
    }).export({ type: 'pkcs1', format: 'pem' })

    const result = parseEnv({ ...baseEnv, ...appEnv, GITHUB_APP_PRIVATE_KEY: undersizedKey })

    expect(result.success ? null : result.error.format().GITHUB_APP_PRIVATE_KEY?._errors).toEqual([
      'Must be a valid RSA private key in PEM format with at least 2048 bits',
    ])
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
