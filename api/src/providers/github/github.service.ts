import { Injectable } from '@nestjs/common'
import axios, { type AxiosInstance } from 'axios'
import type { EitherResponse } from '@/infra/http.types'
import { env } from '@/providers/config/env'
import { CustomLogger } from '@/providers/logger/custom-logger.service'
import type {
  GitHubInstalledRepository,
  GitHubUserDetails,
  RepositoryBranchDetails,
  RepositoryContributor,
  RepositoryDetails,
} from './github.types'
import { GitHubAppService, githubApiHeaders, preserveGitHubId } from './github-app.service'

type GitHubBranch = {
  name: string
  protected: boolean
}

type GitHubCommit = {
  sha: string
}

type GitHubContributorStats = {
  total: number
  author: { login: string } | null
}

type GitHubUserResponse = {
  login: string
  avatar_url: string
  html_url: string
  bio: string | null
  created_at: string
  public_repos: number
}

type GitHubOpenGraphImageResponse = {
  data?: {
    repository: {
      openGraphImageUrl: string | null
    } | null
  }
}

@Injectable()
export class GitHubService {
  private readonly publicClient = axios.create({
    baseURL: env.GITHUB_BASE_URL,
    headers: githubApiHeaders,
    timeout: env.GITHUB_TIMEOUT,
  })

  constructor(
    private readonly logger: CustomLogger,
    private readonly gitHubAppService: GitHubAppService,
  ) {}

  private async createInstallationClient(): Promise<AxiosInstance> {
    const token = await this.gitHubAppService.getInstallationToken()
    return axios.create({
      baseURL: env.GITHUB_BASE_URL,
      headers: { ...githubApiHeaders, Authorization: `Bearer ${token}` },
      timeout: env.GITHUB_TIMEOUT,
      sensitiveHeaders: ['Authorization'],
    })
  }

  async getUserDetails(username: string): Promise<GitHubUserDetails | null> {
    try {
      this.logger.info(`GET GitHub user details: ${username}`)
      const client = env.GITHUB_APP_ENABLED
        ? await this.createInstallationClient()
        : this.publicClient
      const response = await client.get<GitHubUserResponse>(
        `/users/${encodeURIComponent(username)}`,
      )

      return {
        login: response.data.login,
        avatarUrl: response.data.avatar_url,
        profileUrl: response.data.html_url,
        bio: response.data.bio,
        createdAt: response.data.created_at,
        publicRepos: response.data.public_repos,
      }
    } catch {
      this.logger.error('Failed to get GitHub user details')
      return null
    }
  }

  async getInstalledRepository(repositoryUrl: string): Promise<GitHubInstalledRepository | null> {
    try {
      return await this.lookupInstalledRepository(repositoryUrl)
    } catch {
      this.logger.error('Failed to get installed GitHub repository')
      return null
    }
  }

  getInstalledRepositoryStrict(repositoryUrl: string): Promise<GitHubInstalledRepository | null> {
    return this.lookupInstalledRepository(repositoryUrl)
  }

  private async lookupInstalledRepository(
    repositoryUrl: string,
  ): Promise<GitHubInstalledRepository | null> {
    try {
      const { owner, repository } = this.parseRepositoryUrl(repositoryUrl)
      if (!(await this.gitHubAppService.isRepositoryInstalled(owner, repository))) return null
      const client = await this.createInstallationClient()
      const { data } = await client.get<GitHubInstalledRepository>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`,
        { parseReviver: preserveGitHubId },
      )
      if (typeof data.id !== 'string' || !/^[1-9]\d*$/.test(data.id)) {
        throw new Error('Missing GitHub repository ID')
      }
      return { id: data.id }
    } catch {
      throw new Error('Failed to get installed GitHub repository')
    }
  }

  async getRepositoryFromUrl(repositoryUrl: string): Promise<EitherResponse<RepositoryDetails>> {
    try {
      const { owner, repository } = this.parseRepositoryUrl(repositoryUrl)
      this.logger.info(`GET GitHub repository details: ${owner}/${repository}`)
      const client = await this.createInstallationClient()
      const repositoryPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`
      const { data } =
        await client.get<Omit<RepositoryDetails, 'branches' | 'commitCount'>>(repositoryPath)
      const repositoryBranches = await this.getBranches(client, repositoryPath)
      const branches: RepositoryBranchDetails[] = []
      for (let index = 0; index < repositoryBranches.length; index += 5) {
        const batch = repositoryBranches.slice(index, index + 5)
        const batchDetails = await Promise.all(
          batch.map(
            async (branch): Promise<RepositoryBranchDetails> => ({
              name: branch.name,
              protected: branch.protected,
              default: branch.name === data.default_branch,
              commitCount: await this.getCommitCount(client, repositoryPath, branch.name),
            }),
          ),
        )
        branches.push(...batchDetails)
      }
      const defaultBranch = branches.find((branch) => branch.default)

      return {
        success: true,
        id: data.id,
        node_id: data.node_id,
        name: data.name,
        full_name: data.full_name,
        private: data.private,
        html_url: data.html_url,
        description: data.description,
        fork: data.fork,
        url: data.url,
        created_at: data.created_at,
        updated_at: data.updated_at,
        pushed_at: data.pushed_at,
        homepage: data.homepage,
        size: data.size,
        stargazers_count: data.stargazers_count,
        watchers_count: data.watchers_count,
        language: data.language,
        forks_count: data.forks_count,
        open_issues_count: data.open_issues_count,
        default_branch: data.default_branch,
        topics: data.topics,
        visibility: data.visibility,
        archived: data.archived,
        disabled: data.disabled,
        commitCount: defaultBranch?.commitCount ?? 0,
        branches,
      }
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined
      const isNotFound = status === 404

      this.logger.error('Failed to get GitHub repository details')

      return {
        success: false,
        errKey: isNotFound ? 'repositoryNotFound' : 'error',
        message: isNotFound ? 'GitHub repository not found' : 'Failed to get GitHub repository',
        friendlyMessage: isNotFound
          ? 'Repositório do GitHub não encontrado. Verifique a URL vinculada.'
          : 'Falha ao buscar o repositório no GitHub.',
      }
    }
  }

  async getRepositoryOpenGraphImageUrl(repositoryUrl: string): Promise<string | null> {
    try {
      const { owner, repository } = this.parseRepositoryUrl(repositoryUrl)
      this.logger.info(`GET GitHub repository social preview: ${owner}/${repository}`)
      const client = await this.createInstallationClient()
      const response = await client.post<GitHubOpenGraphImageResponse>('/graphql', {
        query: `
          query RepositoryOpenGraphImage($owner: String!, $name: String!) {
            repository(owner: $owner, name: $name) {
              openGraphImageUrl
            }
          }
        `,
        variables: { owner, name: repository },
      })

      return response.data.data?.repository?.openGraphImageUrl ?? null
    } catch {
      this.logger.error('Failed to get GitHub repository social preview')
      return null
    }
  }

  async getRepositoryContributors(repositoryUrl: string): Promise<RepositoryContributor[]> {
    try {
      const { owner, repository } = this.parseRepositoryUrl(repositoryUrl)
      const client = await this.createInstallationClient()
      const response = await client.get<GitHubContributorStats[]>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/stats/contributors`,
      )
      return response.data.flatMap((contributor) =>
        contributor.author ? [{ login: contributor.author.login, commits: contributor.total }] : [],
      )
    } catch {
      this.logger.error('Failed to get repository contributors')
      return []
    }
  }

  private async getBranches(
    client: AxiosInstance,
    repositoryPath: string,
  ): Promise<GitHubBranch[]> {
    const branches: GitHubBranch[] = []
    let pageUrl: string | undefined = `${repositoryPath}/branches?per_page=100`

    const apiOrigin = new URL(env.GITHUB_BASE_URL).origin

    while (pageUrl) {
      const response = await client.get<GitHubBranch[]>(pageUrl)
      branches.push(...response.data)
      pageUrl = this.getLinkUrl(response.headers.link, 'next')
      if (pageUrl && new URL(pageUrl, env.GITHUB_BASE_URL).origin !== apiOrigin) {
        throw new Error('Invalid GitHub pagination link')
      }
    }

    return branches
  }

  private async getCommitCount(
    client: AxiosInstance,
    repositoryPath: string,
    branch: string,
  ): Promise<number> {
    const response = await client.get<GitHubCommit[]>(
      `${repositoryPath}/commits?sha=${encodeURIComponent(branch)}&per_page=1`,
    )
    const lastPage = this.getLinkPage(response.headers.link, 'last')
    return lastPage ?? response.data.length
  }

  private getLinkPage(linkHeader: string | undefined, relation: string): number | undefined {
    const linkUrl = this.getLinkUrl(linkHeader, relation)
    if (!linkUrl) return undefined

    const page = Number(new URL(linkUrl).searchParams.get('page'))
    return Number.isInteger(page) && page >= 1 ? page : undefined
  }

  private getLinkUrl(linkHeader: string | undefined, relation: string): string | undefined {
    if (!linkHeader) return undefined

    for (const link of linkHeader.split(',')) {
      const match = link.match(/<([^>]+)>;\s*rel="([^"]+)"/)
      if (match?.[2] === relation) return match[1]
    }

    return undefined
  }

  private parseRepositoryUrl(repositoryUrl: string) {
    const url = new URL(repositoryUrl)
    if (
      url.protocol !== 'https:' ||
      (url.hostname !== 'github.com' && url.hostname !== 'www.github.com') ||
      url.username ||
      url.password ||
      url.port ||
      url.search ||
      url.hash
    ) {
      throw new Error('Invalid GitHub repository URL')
    }

    const parts = url.pathname.split('/').filter(Boolean)
    if (parts.length !== 2) throw new Error('Invalid GitHub repository URL')

    const [owner, rawRepository] = parts
    const repository = rawRepository.replace(/\.git$/, '')
    if (!owner || !repository) throw new Error('Invalid GitHub repository URL')

    return { owner, repository }
  }
}
