import { joinCapEndpoint, normalizeCapBaseUrl } from './cap-url'

type CapClientEnv = Record<string, string | boolean | undefined>

export interface CapClientConfig {
  capBaseUrl: string
  capEndpoint: string
  siteKey: string
}

// 浏览器端只需要公开配置：服务地址用于展示/加载静态资源，endpoint 供组件请求 challenge/redeem。
export function resolveCapClientConfig(env: CapClientEnv): CapClientConfig {
  const capBaseUrl = normalizeCapBaseUrl(readRequiredEnv(env, 'VITE_CAP_BASE_URL'))
  const endpointBase = readRequiredEnv(env, 'VITE_CAP_API_ENDPOINT')
  const siteKey = readRequiredEnv(env, 'VITE_CAP_SITE_KEY')

  return {
    capBaseUrl,
    // VITE_CAP_API_ENDPOINT 只保存公共前缀，例如 /cap/；真正请求路径按 site key 拼接。
    capEndpoint: joinCapEndpoint(endpointBase, siteKey),
    siteKey,
  }
}

function readRequiredEnv(env: CapClientEnv, key: string): string {
  const value = env[key]

  if (!value) {
    throw new Error(`[captcha-examples] 缺少环境变量：${key}`)
  }

  if (typeof value !== 'string') {
    throw new TypeError(`[captcha-examples] 环境变量 ${key} 必须是字符串`)
  }

  return value
}
