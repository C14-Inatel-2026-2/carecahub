import { Module } from '@nestjs/common'
import { GitHubModule } from '@/providers/github/github.module'
import { GitHubIntegrationController } from './github-integration.controller'
import { GitHubIntegrationService } from './github-integration.service'

@Module({
  imports: [GitHubModule],
  controllers: [GitHubIntegrationController],
  providers: [GitHubIntegrationService],
  exports: [GitHubIntegrationService],
})
export class GitHubIntegrationModule {}
