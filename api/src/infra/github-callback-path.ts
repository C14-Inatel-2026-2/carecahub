import type { Request } from 'express'

export const GITHUB_CALLBACK_PATH = '/auth/github/callback'

export function isGithubCallbackRequest(request: Request): boolean {
  const url = request.originalUrl || request.path || request.url
  const path = url.split('?', 1)[0].replace(/\/+$/, '').toLowerCase()
  return path === GITHUB_CALLBACK_PATH
}
