import type { EitherResponse } from '@/infra/http.types'
import type {
  GitHubInstalledRepository,
  GitHubUserDetails,
  RepositoryDetails,
} from './github.types'

export abstract class IGitHubService {
  abstract getUserDetails(username: string): Promise<GitHubUserDetails | null>
  abstract getInstalledRepository(repositoryUrl: string): Promise<GitHubInstalledRepository | null>
  abstract getInstalledRepositoryStrict(
    repositoryUrl: string,
  ): Promise<GitHubInstalledRepository | null>
  abstract getRepositoryFromUrl(repositoryUrl: string): Promise<EitherResponse<RepositoryDetails>>
  abstract getRepositoryOpenGraphImageUrl(repositoryUrl: string): Promise<string | null>
}
