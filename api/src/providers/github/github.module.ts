import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { GitHubService } from './github.service'
import { GitHubAppService } from './github-app.service'
import { GitHubWebhookController } from './github-webhook.controller'
import { GitHubWebhookService } from './github-webhook.service'

@Module({
  imports: [JwtModule.register({})],
  controllers: [GitHubWebhookController],
  providers: [GitHubAppService, GitHubService, GitHubWebhookService],
  exports: [GitHubAppService, GitHubService],
})
export class GitHubModule {}
