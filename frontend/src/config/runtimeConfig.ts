function stripTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, '')
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim()
  if (configured) {
    return stripTrailingSlashes(configured)
  }
  return `${window.location.origin}/api`
}

export function getWebSocketUrl(): string {
  const configured = import.meta.env.VITE_WS_URL?.trim()
  if (configured) {
    return stripTrailingSlashes(configured)
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws`
}
