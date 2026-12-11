import { Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import axios from 'axios'
import { env } from '@/providers/config/env'
import type { GitHubIdentity } from './github-app.types'

export const githubApiHeaders = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2026-03-10',
}

const INSTALLATION_TOKEN_REFRESH_WINDOW_MS = 60_000

export function preserveGitHubId(key: string, value: unknown, context?: { source?: string }) {
  // GitHub sends numeric IDs, which can exceed JavaScript's safe integer range.
  if (key === 'id' && typeof value === 'number') return context?.source
  return value
}

@Injectable()
export class GitHubAppService {
  private cachedInstallationToken?: { value: string; expiresAt: number }
  private installationTokenRequest?: Promise<string>

  constructor(private readonly jwtService: JwtService) {}

  async getInstallationToken(): Promise<string> {
    if (
      this.cachedInstallationToken &&
      this.cachedInstallationToken.expiresAt - Date.now() > INSTALLATION_TOKEN_REFRESH_WINDOW_MS
    ) {
      return this.cachedInstallationToken.value
    }

    if (!this.installationTokenRequest) {
      this.installationTokenRequest = this.requestInstallationToken()
    }

    try {
      return await this.installationTokenRequest
    } finally {
      this.installationTokenRequest = undefined
    }
  }

  private async requestInstallationToken(): Promise<string> {
    const { GITHUB_APP_ENABLED: enabled, GITHUB_APP_INSTALLATION_ID: installationId } = env
    if (!enabled) throw new Error('GitHub App is disabled')
    if (!installationId) throw new Error('Missing GitHub App installation ID')

    try {
      const jwt = await this.signAppJwt()
      const { data } = await axios.post<{ token?: string; expires_at?: string }>(
        `/app/installations/${installationId}/access_tokens`,
        undefined,
        {
          baseURL: env.GITHUB_BASE_URL,
          headers: { ...githubApiHeaders, Authorization: `Bearer ${jwt}` },
          timeout: env.GITHUB_TIMEOUT,
          maxRedirects: 0,
        },
      )
      if (!data.token) throw new Error('Missing installation token')
      const expiresAt = data.expires_at ? Date.parse(data.expires_at) : Number.NaN
      if (Number.isFinite(expiresAt)) {
        this.cachedInstallationToken = { value: data.token, expiresAt }
      }
      return data.token
    } catch {
      throw new Error('Failed to get GitHub installation token')
    }
  }

  async isRepositoryInstalled(owner: string, repository: string): Promise<boolean> {
    const { GITHUB_APP_ENABLED: enabled, GITHUB_APP_INSTALLATION_ID: installationId } = env
    if (!enabled || !installationId)
      throw new Error('Missing GitHub App installation configuration')

    try {
      const jwt = await this.signAppJwt()
      const baseURL = env.GITHUB_BASE_URL
      const apiOrigin = new URL(baseURL).origin
      const { data } = await axios.get<{ id: string }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/installation`,
        {
          baseURL,
          headers: { ...githubApiHeaders, Authorization: `Bearer ${jwt}` },
          timeout: env.GITHUB_TIMEOUT,
          parseReviver: preserveGitHubId,
          beforeRedirect: ({ href }) => {
            if (new URL(href).origin !== apiOrigin) throw new Error('Invalid GitHub API redirect')
          },
        },
      )
      if (typeof data.id !== 'string' || !/^[1-9]\d*$/.test(data.id)) {
        throw new Error('Missing GitHub installation ID')
      }
      return data.id === installationId
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) return false
      throw new Error('Failed to check GitHub repository installation')
    }
  }

  createUserAuthorizationUrl(input: { state: string; codeChallenge: string }): string {
    const { clientId, callbackUrl } = this.getOAuthSettings()
    const url = new URL('https://github.com/login/oauth/authorize')
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      state: input.state,
      code_challenge: input.codeChallenge,
      code_challenge_method: 'S256',
    }).toString()
    return url.toString()
  }

  async exchangeUserAuthorization(input: {
    code: string
    codeVerifier: string
  }): Promise<GitHubIdentity> {
    const { clientId, clientSecret, callbackUrl } = this.getOAuthSettings()
    try {
      const { data: authorization } = await axios.post<{ access_token?: string }>(
        'https://github.com/login/oauth/access_token',
        new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code: input.code,
          code_verifier: input.codeVerifier,
          redirect_uri: callbackUrl,
        }),
        {
          headers: { Accept: 'application/json' },
          timeout: env.GITHUB_TIMEOUT,
          maxRedirects: 0,
        },
      )
      if (!authorization.access_token) throw new Error('Missing user access token')

      const { data: user } = await axios.get<GitHubIdentity>('/user', {
        baseURL: env.GITHUB_BASE_URL,
        headers: { ...githubApiHeaders, Authorization: `Bearer ${authorization.access_token}` },
        timeout: env.GITHUB_TIMEOUT,
        maxRedirects: 0,
        parseReviver: preserveGitHubId,
      })

      if (
        typeof user.id !== 'string' ||
        !/^[1-9]\d*$/.test(user.id) ||
        typeof user.login !== 'string' ||
        !user.login.trim()
      ) {
        throw new Error('Missing GitHub identity')
      }
      return { id: user.id, login: user.login }
    } catch {
      throw new Error('Failed to exchange GitHub user authorization')
    }
  }

  private signAppJwt(): Promise<string> {
    const { GITHUB_APP_ID: appId, GITHUB_APP_PRIVATE_KEY: privateKey } = env
    if (!appId || !privateKey) throw new Error('Missing GitHub App configuration')

    const now = Math.floor(Date.now() / 1000)
    return this.jwtService.signAsync(
      { iss: appId, iat: now - 60, exp: now + 5 * 60 },
      { algorithm: 'RS256', privateKey },
    )
  }

  private getOAuthSettings() {
    const {
      GITHUB_APP_ENABLED: enabled,
      GITHUB_APP_CLIENT_ID: clientId,
      GITHUB_APP_CLIENT_SECRET: clientSecret,
      GITHUB_APP_CALLBACK_URL: callbackUrl,
    } = env
    if (!enabled) throw new Error('GitHub App is disabled')
    if (!clientId || !clientSecret || !callbackUrl) {
      throw new Error('Missing GitHub App configuration')
    }
    return { clientId, clientSecret, callbackUrl }
  }
}
