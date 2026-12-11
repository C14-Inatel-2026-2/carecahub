import { generateKeyPairSync } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import axios, { type InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/providers/config/env'
import { GitHubAppService } from './github-app.service'

vi.mock('@/providers/config/env', () => ({ env: {} }))

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
})

const callbackUrl = 'https://api.example.com/auth/github/callback'
const jwtService = new JwtService()
let service: GitHubAppService
const originalAdapter = axios.defaults.adapter

function mockGitHub(responses: string[]) {
  const requests: InternalAxiosRequestConfig[] = []
  axios.defaults.adapter = async (config) => {
    requests.push(config)
    const data = responses[requests.length - 1]
    if (data === undefined) throw new Error('Unexpected GitHub request')
    return { data, headers: {}, status: 200, statusText: 'OK', config }
  }
  return requests
}

beforeEach(() => {
  service = new GitHubAppService(jwtService)
  Object.assign(env, {
    GITHUB_BASE_URL: 'https://api.github.com',
    GITHUB_TIMEOUT: 5000,
    GITHUB_APP_ENABLED: true,
    GITHUB_APP_ID: '12345',
    GITHUB_APP_INSTALLATION_ID: '9007199254740999',
    GITHUB_APP_PRIVATE_KEY: privateKey,
    GITHUB_APP_CLIENT_ID: 'test-client-id',
    GITHUB_APP_CLIENT_SECRET: 'test-client-secret',
    GITHUB_APP_CALLBACK_URL: callbackUrl,
  })
})

afterEach(() => {
  axios.defaults.adapter = originalAdapter
})

describe('GitHubAppService', () => {
  it('exchanges a short-lived RS256 App JWT for an installation token', async () => {
    const requests = mockGitHub(['{"token":"test-installation-token"}'])
    const now = Math.floor(Date.now() / 1000)

    await expect(service.getInstallationToken()).resolves.toBe('test-installation-token')

    expect(requests).toHaveLength(1)
    const [request] = requests
    expect(request.method).toBe('post')
    expect(axios.getUri(request)).toBe(
      'https://api.github.com/app/installations/9007199254740999/access_tokens',
    )
    const auth = request.headers.get('Authorization')
    expect(auth).toMatch(/^Bearer /)
    const { iss, iat, exp } = jwtService.verify(String(auth).slice(7), {
      publicKey,
      algorithms: ['RS256'],
    })
    expect(iss).toBe('12345')
    expect(iat).toBeLessThanOrEqual(Math.floor(Date.now() / 1000))
    expect(exp).toBeGreaterThan(now)
    expect(exp - iat).toBeLessThan(10 * 60)
  })

  it('reuses an unexpired installation token', async () => {
    const requests = mockGitHub([
      JSON.stringify({
        token: 'test-installation-token',
        expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      }),
    ])

    await expect(service.getInstallationToken()).resolves.toBe('test-installation-token')
    await expect(service.getInstallationToken()).resolves.toBe('test-installation-token')

    expect(requests).toHaveLength(1)
  })

  it('generates an authorization URL with the configured callback and PKCE challenge', () => {
    const url = new URL(
      service.createUserAuthorizationUrl({ state: 'state+value', codeChallenge: 'pkce-challenge' }),
    )

    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'test-client-id',
      redirect_uri: callbackUrl,
      state: 'state+value',
      code_challenge: 'pkce-challenge',
      code_challenge_method: 'S256',
    })
  })

  it('exchanges the authorization code and returns only the authenticated identity', async () => {
    const requests = mockGitHub([
      '{"access_token":"test-user-token","refresh_token":"test-refresh-token"}',
      '{"id":9007199254740999,"login":"ada","name":"Ada Lovelace"}',
    ])

    const identity = await service.exchangeUserAuthorization({
      code: 'authorization+code',
      codeVerifier: 'pkce-verifier',
    })

    expect(identity).toEqual({ id: '9007199254740999', login: 'ada' })
    expect(requests).toHaveLength(2)
    const [exchange, user] = requests
    expect(exchange.method).toBe('post')
    expect(axios.getUri(exchange)).toBe('https://github.com/login/oauth/access_token')
    expect(exchange.headers.get('Accept')).toBe('application/json')
    expect(Object.fromEntries(new URLSearchParams(exchange.data))).toEqual({
      client_id: 'test-client-id',
      client_secret: 'test-client-secret',
      code: 'authorization+code',
      code_verifier: 'pkce-verifier',
      redirect_uri: callbackUrl,
    })
    expect(user.method).toBe('get')
    expect(axios.getUri(user)).toBe('https://api.github.com/user')
    expect(user.headers.get('Authorization')).toBe('Bearer test-user-token')
  })

  it.each([123, '', '   '])('rejects an invalid GitHub login (%j)', async (login) => {
    mockGitHub(['{"access_token":"test-user-token"}', JSON.stringify({ id: 1, login })])

    await expect(
      service.exchangeUserAuthorization({ code: 'approved', codeVerifier: 'pkce-verifier' }),
    ).rejects.toThrow('Failed to exchange GitHub user authorization')
  })

  it('stops when GitHub rejects the OAuth code', async () => {
    const requests = mockGitHub(['{"error":"bad_verification_code"}'])

    await expect(
      service.exchangeUserAuthorization({ code: 'rejected', codeVerifier: 'pkce-verifier' }),
    ).rejects.toThrow('Failed to exchange GitHub user authorization')
    expect(requests).toHaveLength(1)
  })

  it('makes no installation request when the App is disabled', async () => {
    Object.assign(env, { GITHUB_APP_ENABLED: false })
    const requests = mockGitHub([])

    await expect(service.getInstallationToken()).rejects.toThrow('GitHub App is disabled')
    expect(requests).toHaveLength(0)
  })

  it('discards transport errors that may contain credentials', async () => {
    axios.defaults.adapter = async () => {
      throw new Error('failing request with test-client-secret')
    }

    await expect(
      service.exchangeUserAuthorization({ code: 'rejected', codeVerifier: 'pkce-verifier' }),
    ).rejects.toThrow(/^Failed to exchange GitHub user authorization$/)
  })
})
