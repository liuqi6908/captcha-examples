// 前端展示、Vite 代理和服务端校验都会复用这些 URL 处理函数。
// 统一在这里归一化，可以兼容用户写入的 `cap`、`/cap/`、`http://.../` 等形式。
export function normalizeCapBaseUrl(value: string): string {
  const normalizedValue = value.trim().replace(/\/+$/, '')

  if (!normalizedValue) {
    throw new Error('[captcha-examples] VITE_CAP_BASE_URL 不能为空')
  }

  return normalizedValue
}

export function normalizeCapApiEndpoint(value: string): string {
  const normalizedPath = value
    .trim()
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')

  if (!normalizedPath) {
    throw new Error('[captcha-examples] VITE_CAP_API_ENDPOINT 不能为空')
  }

  return `/${normalizedPath}/`
}

export function joinCapEndpoint(endpointBase: string, siteKey: string): string {
  const normalizedSiteKey = siteKey.trim()

  if (!normalizedSiteKey) {
    throw new Error('[captcha-examples] VITE_CAP_SITE_KEY 不能为空')
  }

  return `${normalizeCapApiEndpoint(endpointBase)}${encodeURIComponent(normalizedSiteKey)}/`
}
