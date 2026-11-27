import { createHash } from 'node:crypto'

const GITHUB_LINK_NONCE = /^[A-Za-z0-9_-]{43}$/

export function isGithubLinkNonce(value: unknown): value is string {
  return typeof value === 'string' && GITHUB_LINK_NONCE.test(value)
}

export function digestGithubLinkNonce(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}
