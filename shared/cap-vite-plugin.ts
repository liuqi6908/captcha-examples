import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import type { CapEnv } from './cap-env'
import { Buffer } from 'node:buffer'
import { normalizeCapApiEndpoint, normalizeCapBaseUrl } from './cap-url'

interface CapVerifyPluginOptions {
  env: CapEnv
}

interface CapMiddlewareConfig {
  capBaseUrl: string
  proxyPathPrefix: string
  siteSecret: string
  verifyPath: string
}

interface RequestContext {
  req: IncomingMessage
  res: ServerResponse
}

interface VerifyContext extends RequestContext {
  capBaseUrl: string
  siteSecret: string
  verifyPath: string
}

interface ProxyContext extends RequestContext {
  capBaseUrl: string
  upstreamPath: string
}

interface VerifyRequestBody extends Record<string, unknown> {
  response?: unknown
  token?: unknown
}

interface SiteVerifyResponse {
  success?: unknown
  error?: unknown
  [key: string]: unknown
}

type MiddlewareNext = () => void

const localVerifyPath = '/api/verify'
const localRequestOrigin = 'http://localhost'
const proxyRequestHeadersToSkip = new Set(['host', 'connection', 'content-length', 'accept-encoding'])
const proxyResponseHeadersToSkip = new Set(['content-encoding', 'content-length', 'transfer-encoding'])

export function capVerifyPlugin({ env }: CapVerifyPluginOptions): Plugin {
  const siteKey = env.VITE_CAP_SITE_KEY
  const config: CapMiddlewareConfig = {
    capBaseUrl: normalizeCapBaseUrl(env.VITE_CAP_BASE_URL),
    proxyPathPrefix: normalizeCapApiEndpoint(env.VITE_CAP_API_ENDPOINT),
    siteSecret: env.CAP_SITE_SECRET,
    verifyPath: `/${encodeURIComponent(siteKey)}/siteverify`,
  }

  // Vite 的中间件同时服务 dev 和 preview：前端只拿令牌，站点私钥永远留在本地服务端。
  const middleware = (req: IncomingMessage, res: ServerResponse, next: MiddlewareNext) => {
    void handleLocalRequest({ req, res, next, ...config })
  }

  return {
    name: 'cap-local-api',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

async function handleLocalRequest({
  req,
  res,
  next,
  capBaseUrl,
  proxyPathPrefix,
  verifyPath,
  siteSecret,
}: CapMiddlewareConfig & RequestContext & { next: MiddlewareNext }): Promise<void> {
  if (!req.url) {
    next()
    return
  }

  const requestPathname = getRequestPathname(req.url)

  if (requestPathname === localVerifyPath) {
    await handleVerify({ req, res, capBaseUrl, verifyPath, siteSecret })
    return
  }

  const upstreamPath = getUpstreamPath(req.url, proxyPathPrefix)
  if (upstreamPath) {
    await proxyCap({ req, res, capBaseUrl, upstreamPath })
    return
  }

  next()
}

async function handleVerify({ req, res, capBaseUrl, verifyPath, siteSecret }: VerifyContext): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { success: false, error: 'Method not allowed' })
    return
  }

  try {
    const body = await readJson<VerifyRequestBody>(req)
    const token = getCaptchaToken(body)

    if (!token) {
      sendJson(res, 400, { success: false, error: 'Missing captcha token.' })
      return
    }

    const verifyUrl = new URL(verifyPath, `${capBaseUrl}/`)
    const upstream = await fetch(verifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: siteSecret, response: token }),
    })
    const result = await readUpstreamJson(upstream)

    sendJson(res, upstream.ok ? 200 : upstream.status, {
      ...result,
      success: Boolean(result.success),
      verifiedAt: new Date().toISOString(),
    })
  }
  catch (error) {
    sendJson(res, 500, {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown verification error.',
    })
  }
}

async function proxyCap({ req, res, capBaseUrl, upstreamPath }: ProxyContext): Promise<void> {
  try {
    const targetUrl = new URL(upstreamPath, `${capBaseUrl}/`)
    const rawBody = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readRawBody(req)

    // 组件仍然认为自己访问当前 Vite 站点，实际 challenge/redeem 请求被转发到 Cap。
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: cleanProxyHeaders(req.headers),
      body: rawBody ? new Uint8Array(rawBody) : undefined,
      redirect: 'manual',
    })
    const payload = Buffer.from(await upstream.arrayBuffer())

    res.statusCode = upstream.status
    upstream.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase()
      if (!proxyResponseHeadersToSkip.has(lowerKey)) {
        res.setHeader(key, value)
      }
    })
    res.end(payload)
  }
  catch (error) {
    sendJson(res, 502, {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to proxy Cap request.',
    })
  }
}

function cleanProxyHeaders(headers: IncomingHttpHeaders): Headers {
  const clean = new Headers()

  for (const [key, value] of Object.entries(headers)) {
    if (proxyRequestHeadersToSkip.has(key.toLowerCase()) || value === undefined) {
      continue
    }
    clean.set(key, Array.isArray(value) ? value.join(', ') : value)
  }

  return clean
}

function getCaptchaToken(body: VerifyRequestBody): string | null {
  const token = typeof body.response === 'string' ? body.response : body.token

  if (typeof token !== 'string' || !token.trim()) {
    return null
  }

  return token
}

async function readJson<T extends Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const raw = await readRawBody(req)
  if (!raw.length) {
    return {} as T
  }
  return JSON.parse(raw.toString('utf8')) as T
}

async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

async function readUpstreamJson(response: Response): Promise<SiteVerifyResponse> {
  const text = await response.text()
  if (!text) {
    return {}
  }
  return JSON.parse(text) as SiteVerifyResponse
}

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

function getUpstreamPath(requestUrl: string, proxyPathPrefix: string): string | null {
  const parsedUrl = new URL(requestUrl, localRequestOrigin)
  const proxyPath = proxyPathPrefix.replace(/\/+$/, '')

  if (parsedUrl.pathname !== proxyPath && !parsedUrl.pathname.startsWith(`${proxyPath}/`)) {
    return null
  }

  const upstreamPathname = parsedUrl.pathname.slice(proxyPath.length) || '/'

  return `${upstreamPathname}${parsedUrl.search}`
}

function getRequestPathname(requestUrl: string): string {
  return new URL(requestUrl, localRequestOrigin).pathname
}
