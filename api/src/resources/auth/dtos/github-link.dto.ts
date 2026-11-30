import { ApiProperty } from '@nestjs/swagger'

export class GitHubLinkResponseDto {
  @ApiProperty()
  ticket: string

  @ApiProperty()
  bootstrapUrl: string
}

export interface GitHubCallbackQueryDto {
  code?: unknown
  state?: unknown
  error?: unknown
}

export type GitHubLinkResult = 'connected' | 'cancelled' | 'conflict' | 'failed'
