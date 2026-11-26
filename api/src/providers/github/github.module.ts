import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { GitHubService } from './github.service'
import { GitHubAppService } from './github-app.service'

@Module({
  imports: [JwtModule.register({})],
  providers: [GitHubAppService, GitHubService],
  exports: [GitHubAppService, GitHubService],
})
export class GitHubModule {}
