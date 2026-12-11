import { applyDecorators, SetMetadata } from '@nestjs/common'

export const IS_PUBLIC_KEY = 'isPublic'
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true)

export const IS_GITHUB_WEBHOOK_KEY = 'isGitHubWebhook'
export const PublicGitHubWebhook = () =>
  applyDecorators(Public(), SetMetadata(IS_GITHUB_WEBHOOK_KEY, true))
