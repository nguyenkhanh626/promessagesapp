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

/**
 * Chuẩn hóa đường dẫn tệp đính kèm (/api/files/...) theo đúng origin/cổng hiện tại
 * (hỗ trợ cả các URL tuyệt đối cũ lưu kèm sai cổng hoặc khác IP mạng LAN).
 */
export function resolveFileUrl(rawUrl?: string): string {
  if (!rawUrl) return ''
  const marker = '/api/files/'
  const markerIdx = rawUrl.indexOf(marker)
  if (markerIdx !== -1) {
    const filePart = rawUrl.slice(markerIdx + marker.length)
    return `${getApiBaseUrl()}/files/${filePart}`
  }
  return rawUrl
}

/**
 * Tạo đường dẫn tải xuống tệp đính kèm kèm tên tệp gốc tiếng Việt chuẩn UTF-8.
 */
export function buildFileDownloadUrl(rawUrl?: string, originalFileName?: string): string {
  const base = resolveFileUrl(rawUrl)
  if (!base) return ''
  const separator = base.includes('?') ? '&' : '?'
  const nameParam = originalFileName ? `&name=${encodeURIComponent(originalFileName)}` : ''
  return `${base}${separator}download=true${nameParam}`
}
