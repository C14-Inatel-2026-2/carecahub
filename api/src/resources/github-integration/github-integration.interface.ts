import type { ServiceOutput } from '@/types'
import type { GetGitHubIntegrationDto } from './dto/get-github-integration.dto'

export type GitHubIntegrationOutput = ServiceOutput<GetGitHubIntegrationDto>

export type GitHubRepositorySyncResult = {
  repositoryId: string
  url: string | null
  status: 'integrated' | 'outsideInstallation' | 'error'
}

export type GitHubRepositorySyncOutput = ServiceOutput<{ data: GitHubRepositorySyncResult[] }>
