import { Get, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { ApiController } from '@/infra/controller.decorator'
import { Roles } from '@/infra/roles.guard'
import type { GitHubRepositorySyncOutput } from './github-integration.interface'
import { GitHubIntegrationService } from './github-integration.service'

@ApiController('github/integration', 'GitHub Integration')
export class GitHubIntegrationController {
  constructor(private readonly integrationService: GitHubIntegrationService) {}

  @Get()
  @Roles(['admin', 'teacher', 'mentor'])
  getStatus() {
    return this.integrationService.getStatus()
  }

  @Post('repositories/sync')
  @HttpCode(HttpStatus.OK)
  @Roles(['admin', 'teacher', 'mentor'])
  async syncRepositories(): GitHubRepositorySyncOutput {
    return { ok: true, data: await this.integrationService.syncRepositories() }
  }
}
