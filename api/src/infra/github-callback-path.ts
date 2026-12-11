import type { Request } from 'express'

export const GITHUB_CALLBACK_PATH = '/auth/github/callback'

export function isGithubCallbackRequest(request: Request): boolean {
  const path =
    request.path || URL.parse(request.originalUrl || request.url, 'http://localhost')?.pathname
  return (
    path?.replace(/\/+$/, '').toLowerCase() === GITHUB_CALLBACK_PATH ||
    request.route?.path === GITHUB_CALLBACK_PATH
  )
}
