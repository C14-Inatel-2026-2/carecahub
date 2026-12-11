export type GitHubIntegrationStatus = {
  ok: true
  installationConfigured: boolean
  installationOperational: boolean
  installationState: 'unknown' | 'active' | 'suspended' | 'removed' | 'restored'
  lastWebhookAt: string | null
  integratedCount: number
  pendingRepositories: { id: string; url: string | null }[]
}

export type GitHubRepositorySyncResult = {
  repositoryId: string
  url: string | null
  status: 'integrated' | 'outsideInstallation' | 'error'
}
