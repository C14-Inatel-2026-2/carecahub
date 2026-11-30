export type GitHubIdentity = {
  id: string
  login: string
}

export const installationStates = {
  created: 'active',
  suspend: 'suspended',
  deleted: 'removed',
  unsuspend: 'restored',
} as const
