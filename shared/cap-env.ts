import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

// 所有示例都从仓库根目录读取同一份 .env.local，避免每个 app 维护重复配置。
export const rootEnvDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const requiredCapEnvKeys = [
  'VITE_CAP_BASE_URL',
  'VITE_CAP_API_ENDPOINT',
  'VITE_CAP_SITE_KEY',
  'CAP_SITE_SECRET',
] as const

type CapEnvKey = typeof requiredCapEnvKeys[number]

export type CapEnv = Record<CapEnvKey, string> & Record<string, string>

export function loadRootCapEnv(mode: string): CapEnv {
  // 第三个参数传空字符串，才能同时读取 VITE_* 和仅供服务端使用的 CAP_SITE_SECRET。
  const env = loadEnv(mode, rootEnvDir, '')
  assertRequiredCapEnv(env)

  return env
}

function assertRequiredCapEnv(env: Record<string, string>): asserts env is CapEnv {
  const missingKeys = requiredCapEnvKeys.filter(key => !env[key])

  if (missingKeys.length) {
    throw new Error(
      [
        `[captcha-examples] 缺少环境变量：${missingKeys.join(', ')}`,
        '请在项目根目录复制 .env.example 为 .env.local，并填写 Cap 配置后再启动项目。',
      ].join('\n'),
    )
  }
}
