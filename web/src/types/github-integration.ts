export type GitHubIntegrationStatus = {
  ok: true
  installationConfigured: boolean
  lastWebhookAt: string | null
  integratedCount: number
  pendingRepositories: { id: string; url: string | null }[]
}

export type GitHubRepositorySyncResult = {
  repositoryId: string
  status: 'integrated' | 'outsideInstallation' | 'error'
}
