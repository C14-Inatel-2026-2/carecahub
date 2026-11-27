import { ApiProperty } from '@nestjs/swagger'

export class GitHubLinkResponseDto {
  @ApiProperty()
  authorizationUrl: string
}

export interface GitHubCallbackQueryDto {
  code?: unknown
  state?: unknown
  error?: unknown
}

export type GitHubLinkResult = 'connected' | 'cancelled' | 'conflict' | 'failed'
