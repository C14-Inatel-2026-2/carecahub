import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/providers/config/env'
import { GitHubService } from './github.service'
import { GitHubAppService } from './github-app.service'

type GitHubResponse = {
  data: unknown
  headers?: Record<string, string>
  status?: number
}

const originalAdapter = axios.defaults.adapter
const originalEnv = { ...env }
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
})
const appId = '12345'
const installationId = '9007199254740995'
const logger = { info() {}, error() {} } as never

afterEach(() => {
  axios.defaults.adapter = originalAdapter
  Object.assign(env, {
    GITHUB_APP_ENABLED: originalEnv.GITHUB_APP_ENABLED,
    GITHUB_APP_ID: originalEnv.GITHUB_APP_ID,
    GITHUB_APP_PRIVATE_KEY: originalEnv.GITHUB_APP_PRIVATE_KEY,
    GITHUB_APP_INSTALLATION_ID: originalEnv.GITHUB_APP_INSTALLATION_ID,
  })
})

function createService(responses: Record<string, GitHubResponse>, get = vi.fn()) {
  const requestedPaths: string[] = []
  const requests: InternalAxiosRequestConfig[] = []
  const appService = new GitHubAppService(new JwtService())
  const getInstallationToken = vi
    .spyOn(appService, 'getInstallationToken')
    .mockResolvedValue('test-installation-token')
  axios.defaults.adapter = async (config) => {
    const path = config.url ?? ''
    requestedPaths.push(path)
    requests.push(config)
    const response = responses[path] ?? (await get(path))
    if (!response) throw new Error(`Unexpected GitHub request: ${path}`)
    const status = response.status ?? 200
    const result = { status, statusText: '', headers: {}, ...response, config }
    if (status >= 400)
      throw new AxiosError('GitHub request failed', undefined, config, undefined, result)
    return result
  }

  const service = new GitHubService(logger, appService)
  return { service, requestedPaths, requests, getInstallationToken }
}

describe('GitHubService.getRepositoryFromUrl', () => {
  it('returns supported repository details without clone credentials or nested repositories', async () => {
    const details = {
      id: 1,
      node_id: 'R_example',
      name: 'api',
      full_name: 'acme/api',
      private: true,
      html_url: 'https://github.com/acme/api',
      description: 'API repository',
      fork: true,
      url: 'https://api.github.com/repos/acme/api',
      created_at: '2020-01-01T00:00:00Z',
      updated_at: '2020-02-01T00:00:00Z',
      pushed_at: null,
      homepage: null,
      size: 10,
      stargazers_count: 3,
      watchers_count: 3,
      language: 'TypeScript',
      forks_count: 1,
      open_issues_count: 2,
      default_branch: 'main',
      topics: ['api'],
      visibility: 'private',
      archived: false,
      disabled: false,
    }
    const { service, requestedPaths, requests, getInstallationToken } = createService({
      '/repos/acme/api': {
        data: {
          ...details,
          temp_clone_token: 'test-clone-credential',
          parent: { id: 2, temp_clone_token: 'test-parent-credential' },
          source: { id: 3, temp_clone_token: 'test-source-credential' },
        },
      },
      '/repos/acme/api/branches?per_page=100': {
        data: [
          { name: 'main', protected: true },
          { name: 'feature/example', protected: false },
        ],
      },
      '/repos/acme/api/commits?sha=main&per_page=1': {
        data: [{ sha: 'main-head' }],
        headers: {
          link: '<https://api.github.com/repositories/1/commits?sha=main&per_page=1&page=42>; rel="last"',
        },
      },
      '/repos/acme/api/commits?sha=feature%2Fexample&per_page=1': {
        data: [{ sha: 'feature-head' }],
        headers: {
          link: '<https://api.github.com/repositories/1/commits?sha=feature%2Fexample&per_page=1&page=7>; rel="last"',
        },
      },
    })

    const result = await service.getRepositoryFromUrl('https://github.com/acme/api.git/')

    assert.deepEqual(requestedPaths, [
      '/repos/acme/api',
      '/repos/acme/api/branches?per_page=100',
      '/repos/acme/api/commits?sha=main&per_page=1',
      '/repos/acme/api/commits?sha=feature%2Fexample&per_page=1',
    ])
    expect(getInstallationToken).toHaveBeenCalledTimes(1)
    expect(requests.map(({ headers }) => headers.get('Authorization'))).toEqual(
      Array(4).fill('Bearer test-installation-token'),
    )
    assert.deepEqual(result, {
      success: true,
      ...details,
      commitCount: 42,
      branches: [
        { name: 'main', protected: true, default: true, commitCount: 42 },
        { name: 'feature/example', protected: false, default: false, commitCount: 7 },
      ],
    })
  })

  it('rejects a GitHub URL containing a query string', async () => {
    const { service, requestedPaths } = createService({})

    const result = await service.getRepositoryFromUrl(
      'https://github.com/acme/api?access_token=secret',
    )

    assert.equal(result.success, false)
    assert.deepEqual(requestedPaths, [])
  })

  it('counts branches returned on subsequent GitHub pages', async () => {
    const nextBranchesPage = 'https://api.github.com/repos/acme/api/branches?per_page=100&page=2'
    const { service } = createService({
      '/repos/acme/api': {
        data: {
          id: 1,
          name: 'api',
          full_name: 'acme/api',
          private: false,
          default_branch: 'main',
        },
      },
      '/repos/acme/api/branches?per_page=100': {
        data: [{ name: 'main', protected: true }],
        headers: { link: `<${nextBranchesPage}>; rel="next"` },
      },
      [nextBranchesPage]: {
        data: [{ name: 'release', protected: false }],
      },
      '/repos/acme/api/commits?sha=main&per_page=1': {
        data: [{ sha: 'main-head' }],
      },
      '/repos/acme/api/commits?sha=release&per_page=1': {
        data: [],
      },
    })

    const result = await service.getRepositoryFromUrl('https://github.com/acme/api')

    assert.equal(result.success, true)
    if (!result.success) return
    assert.deepEqual(result.branches, [
      { name: 'main', protected: true, default: true, commitCount: 1 },
      { name: 'release', protected: false, default: false, commitCount: 0 },
    ])
  })

  it('never sends the installation token to another origin from a pagination link', async () => {
    const { service, requestedPaths } = createService({
      '/repos/acme/api': { data: { default_branch: 'main' } },
      '/repos/acme/api/branches?per_page=100': {
        data: [],
        headers: { link: '<https://example.com/repos/acme/api/branches?page=2>; rel="next"' },
      },
    })

    const result = await service.getRepositoryFromUrl('https://github.com/acme/api')

    expect(result.success).toBe(false)
    expect(requestedPaths).toEqual(['/repos/acme/api', '/repos/acme/api/branches?per_page=100'])
  })

  it('limits simultaneous commit count requests', async () => {
    const repositoryBranches = Array.from({ length: 12 }, (_, index) => ({
      name: `branch-${index}`,
      protected: false,
    }))
    let activeCommitRequests = 0
    let maximumActiveCommitRequests = 0
    const { service } = createService(
      {
        '/repos/acme/api': {
          data: {
            id: 1,
            name: 'api',
            full_name: 'acme/api',
            private: false,
            default_branch: 'branch-0',
          },
        },
        '/repos/acme/api/branches?per_page=100': { data: repositoryBranches },
      },
      vi.fn(async () => {
        activeCommitRequests += 1
        maximumActiveCommitRequests = Math.max(maximumActiveCommitRequests, activeCommitRequests)
        await new Promise((resolve) => setTimeout(resolve, 5))
        activeCommitRequests -= 1
        return { data: [{ sha: 'head' }] }
      }),
    )

    const result = await service.getRepositoryFromUrl('https://github.com/acme/api')

    assert.equal(result.success, true)
    assert.equal(maximumActiveCommitRequests <= 5, true)
  })
})

describe('GitHubService.getRepositoryContributors', () => {
  it('returns each GitHub contributor with their total commits', async () => {
    const { service, requestedPaths, requests } = createService({
      '/repos/acme/api/stats/contributors': {
        data: [
          { total: 12, author: { login: 'ada' } },
          { total: 4, author: null },
        ],
      },
    })

    const result = await service.getRepositoryContributors('https://github.com/acme/api')

    assert.deepEqual(result, [{ login: 'ada', commits: 12 }])
    assert.deepEqual(requestedPaths, ['/repos/acme/api/stats/contributors'])
    expect(requests[0].headers.get('Authorization')).toBe('Bearer test-installation-token')
  })
})

describe('GitHubService.getUserDetails', () => {
  it('uses the installation token when mapping public profile fields', async () => {
    Object.assign(env, { GITHUB_APP_ENABLED: true })
    const { service, requestedPaths, requests, getInstallationToken } = createService({
      '/users/ada%2Flovelace': {
        data: {
          login: 'ada',
          avatar_url: 'https://avatars.githubusercontent.com/u/1',
          html_url: 'https://github.com/ada',
          bio: 'Programmer',
          created_at: '2020-09-01T00:00:00Z',
          public_repos: 0,
        },
      },
    })

    const result = await service.getUserDetails('ada/lovelace')

    assert.deepEqual(result, {
      login: 'ada',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1',
      profileUrl: 'https://github.com/ada',
      bio: 'Programmer',
      createdAt: '2020-09-01T00:00:00Z',
      publicRepos: 0,
    })
    assert.deepEqual(requestedPaths, ['/users/ada%2Flovelace'])
    expect(requests[0].headers.get('Authorization')).toBe('Bearer test-installation-token')
    expect(getInstallationToken).toHaveBeenCalledTimes(1)
  })

  it('returns null when GitHub fails', async () => {
    const { service } = createService({ '/users/ada': { data: {}, status: 404 } })

    assert.equal(await service.getUserDetails('ada'), null)
  })
})

describe('GitHubService.getRepositoryOpenGraphImageUrl', () => {
  it('gets the social preview URL through the GitHub GraphQL API', async () => {
    const { service, requests } = createService({
      '/graphql': {
        data: {
          data: {
            repository: {
              openGraphImageUrl: 'https://repository-images.githubusercontent.com/1/preview',
            },
          },
        },
      },
    })

    const result = await service.getRepositoryOpenGraphImageUrl('https://github.com/acme/api')

    assert.equal(result, 'https://repository-images.githubusercontent.com/1/preview')
    assert.equal(requests.length, 1)
    const [request] = requests
    assert.equal(request.url, '/graphql')
    expect(request.headers.get('Authorization')).toBe('Bearer test-installation-token')
    const body = JSON.parse(request.data)
    assert.deepEqual(body.variables, { owner: 'acme', name: 'api' })
    assert.match(body.query, /openGraphImageUrl/)
  })

  it('returns null when the GitHub GraphQL request fails', async () => {
    const { service } = createService({ '/graphql': { data: {}, status: 503 } })

    assert.equal(await service.getRepositoryOpenGraphImageUrl('https://github.com/acme/api'), null)
  })
})

describe('GitHubService.getInstalledRepository', () => {
  function configureApp() {
    Object.assign(env, {
      GITHUB_APP_ENABLED: true,
      GITHUB_APP_ID: appId,
      GITHUB_APP_PRIVATE_KEY: privateKey,
      GITHUB_APP_INSTALLATION_ID: installationId,
    })
  }

  it('uses an App JWT to confirm the installation and returns the exact repository ID', async () => {
    configureApp()
    const { service, requests, requestedPaths } = createService({
      '/repos/acme/api': { data: '{"id":9007199254740999,"full_name":"acme/api"}' },
      '/repos/acme/api/installation': { data: '{"id":9007199254740995}' },
    })

    await expect(
      service.getInstalledRepository('https://github.com/acme/api.git/'),
    ).resolves.toEqual({ id: '9007199254740999' })
    expect(requestedPaths).toEqual(['/repos/acme/api/installation', '/repos/acme/api'])
    const [installation, metadata] = requests
    expect(metadata.headers.get('Authorization')).toBe('Bearer test-installation-token')
    expect(installation.method).toBe('get')
    const authorization = installation.headers.get('Authorization')
    expect(authorization).toMatch(/^Bearer /)
    expect(
      new JwtService().verify(String(authorization).slice(7), {
        publicKey,
        algorithms: ['RS256'],
      }),
    ).toMatchObject({ iss: appId })
  })

  it.each([{ data: '{"id":9007199254740996}' }, { data: {}, status: 404 }])(
    'returns null for an unselected repository without relying on public metadata',
    async (installation) => {
      configureApp()
      const { service, requestedPaths } = createService({
        '/repos/acme/api': { data: '{"id":123,"full_name":"acme/api","private":false}' },
        '/repos/acme/api/installation': installation,
      })

      await expect(
        service.getInstalledRepository('https://github.com/acme/api'),
      ).resolves.toBeNull()
      expect(requestedPaths).toEqual(['/repos/acme/api/installation'])
    },
  )

  it('treats a metadata 404 after confirmed installation membership as a strict lookup failure', async () => {
    configureApp()
    const { service } = createService({
      '/repos/acme/api/installation': { data: `{"id":${installationId}}` },
      '/repos/acme/api': { data: {}, status: 404 },
    })

    await expect(
      service.getInstalledRepositoryStrict('https://github.com/acme/api'),
    ).rejects.toThrow(/^Failed to get installed GitHub repository$/)
    await expect(service.getInstalledRepository('https://github.com/acme/api')).resolves.toBeNull()
  })

  it('returns null without a repository request when the installation is unavailable', async () => {
    configureApp()
    const { service, getInstallationToken, requestedPaths } = createService({
      '/repos/acme/api/installation': { data: `{"id":${installationId}}` },
    })
    getInstallationToken.mockRejectedValue(new Error('Installation unavailable'))

    await expect(service.getInstalledRepository('https://github.com/acme/api')).resolves.toBeNull()
    expect(requestedPaths).toEqual(['/repos/acme/api/installation'])
  })

  it.each([403, 429, 503])(
    'distinguishes an installation lookup failure (%i) from non-membership for reconciliation',
    async (status) => {
      configureApp()
      const { service } = createService({
        '/repos/acme/api': { data: '{"id":123}' },
        '/repos/acme/api/installation': { data: { message: 'test-provider-secret' }, status },
      })
      const url = 'https://github.com/acme/api'

      await expect(service.getInstalledRepositoryStrict(url)).rejects.toThrow(
        /^Failed to get installed GitHub repository$/,
      )
      await expect(service.getInstalledRepository(url)).resolves.toBeNull()
    },
  )

  it('returns null from the strict lookup for a repository outside the installation', async () => {
    configureApp()
    const { service } = createService({
      '/repos/acme/api': { data: '{"id":123}' },
      '/repos/acme/api/installation': { data: {}, status: 404 },
    })

    await expect(
      service.getInstalledRepositoryStrict('https://github.com/acme/api'),
    ).resolves.toBeNull()
  })

  it('checks membership before requesting metadata for an unselected private repository', async () => {
    configureApp()
    const { service, getInstallationToken, requestedPaths } = createService({
      '/repos/acme/private': { data: {}, status: 403 },
      '/repos/acme/private/installation': { data: {}, status: 404 },
    })

    await expect(
      service.getInstalledRepositoryStrict('https://github.com/acme/private'),
    ).resolves.toBeNull()
    expect(getInstallationToken).not.toHaveBeenCalled()
    expect(requestedPaths).toEqual(['/repos/acme/private/installation'])
  })

  it('rejects an invalid URL before obtaining a token', async () => {
    const { service, requests, getInstallationToken } = createService({})

    await expect(service.getInstalledRepository('https://example.com/acme/api')).resolves.toBeNull()
    expect(getInstallationToken).not.toHaveBeenCalled()
    expect(requests).toHaveLength(0)
  })
})
