type EnvironmentScope = 'local' | 'development' | 'test' | 'production'

export function shouldServeLocalUploads(scope: EnvironmentScope) {
  return scope !== 'production'
}
