import type { CapWidgetLanguage } from '../../../shared/cap-widget-controls'
import { resolveCapClientConfig } from '../../../shared/cap-client-config'
import {
  capWidgetLanguageOptions,
  defaultCapWidgetLanguage,
  normalizeCapWidgetLanguage,
  setCapWidgetCreditsVisibility,
  setCapWidgetLanguage,
} from '../../../shared/cap-widget-controls'
import '../../../shared/demo.css'

const {
  capBaseUrl,
  capEndpoint,
  siteKey,
} = resolveCapClientConfig(import.meta.env)

interface CapSolveEvent extends CustomEvent {
  detail: {
    token: string
  }
}

interface CapProgressEvent extends CustomEvent {
  detail: {
    progress: number
  }
}

interface CapErrorEvent extends CustomEvent {
  detail: {
    message?: string
  }
}

interface SolveResult {
  success: boolean
  token: string
}

interface VerifyResult {
  success: boolean
  error?: string
  [key: string]: unknown
}

interface ProgrammaticCap {
  solve: () => Promise<SolveResult>
  reset: () => void
}

interface CapWidgetElement extends HTMLElement {
  reset: () => void
}

declare global {
  interface Window {
    Cap: new (config: { apiEndpoint: string }) => ProgrammaticCap
  }
}

const form = queryRequired<HTMLFormElement>('[data-demo-form]')
let widget = queryRequired<CapWidgetElement>('[data-cap-widget]')
const tokenChip = queryRequired<HTMLElement>('[data-token-chip]')
const notice = queryRequired<HTMLElement>('[data-notice]')
const submitButton = queryRequired<HTMLButtonElement>('[data-submit]')
const resetButton = queryRequired<HTMLButtonElement>('[data-reset]')
const programmaticButton = queryRequired<HTMLButtonElement>('[data-programmatic]')
let floatingButton = queryRequired<HTMLButtonElement>('[data-floating-trigger]')
const languageSelect = queryRequired<HTMLSelectElement>('[data-language]')
const creditsToggle = queryRequired<HTMLInputElement>('[data-credits]')
const logList = queryRequired<HTMLElement>('[data-log-list]')
const siteKeyText = queryRequired<HTMLElement>('[data-config=\'site-key\']')
const baseUrlText = queryRequired<HTMLElement>('[data-config=\'base-url\']')
let floatingWidget = queryRequired<CapWidgetElement>('[data-floating-widget]')
const initialNotice = '等待 Cap 完成验证。'

siteKeyText.textContent = siteKey
baseUrlText.textContent = capBaseUrl
widget.setAttribute('data-cap-api-endpoint', capEndpoint)
floatingWidget.setAttribute('data-cap-api-endpoint', capEndpoint)
setupLanguageSelect()
setCapWidgetLanguage(widget, defaultCapWidgetLanguage)
setCapWidgetLanguage(floatingWidget, defaultCapWidgetLanguage)

let token = ''

initialize().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Cap 静态资源加载失败。'
  setNotice('error', message)
  pushLog('验证错误', message)
})

async function initialize(): Promise<void> {
  await loadCapWidgetScript(capBaseUrl)
  await loadCapFloatingScript(capBaseUrl)
  syncAllCreditsVisibility()
  pushLog('就绪', 'HTML 示例已启动')
  bindWidgetEvents(widget)
  bindFloatingWidgetEvents(floatingWidget)
  bindFloatingButtonEvent(floatingButton)

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const formData = new FormData(form)
    const response = token || formData.get('cap-token')

    if (typeof response !== 'string' || !response) {
      setNotice('error', '请先完成 Cap 验证。')
      return
    }

    submitButton.disabled = true
    submitButton.textContent = '校验中'
    const result = await verifyToken(response)
    pushLog('服务端校验', JSON.stringify(result))
    submitButton.disabled = false
    submitButton.textContent = '提交并校验'

    if (result.success) {
      setNotice('success', `服务端校验通过：${formData.get('email')}`)
      widget.reset()
      form.reset()
      token = ''
    }
    else {
      setNotice('error', result.error || '服务端校验失败，令牌可能已被使用。')
    }
  })

  resetButton.addEventListener('click', () => {
    widget.reset()
    setNotice('info', initialNotice)
  })

  languageSelect.addEventListener('change', () => {
    const language = normalizeCapWidgetLanguage(languageSelect.value)
    languageSelect.value = language
    remountWidgets(language)
  })

  creditsToggle.addEventListener('change', () => {
    syncAllCreditsVisibility()
  })

  programmaticButton.addEventListener('click', async () => {
    programmaticButton.disabled = true
    programmaticButton.textContent = '处理中'
    setNotice('info', '正在通过程序化模式获取令牌。')

    try {
      // HTML 示例不安装 npm 包，程序化 API 来自本地 assets/widget.js 暴露的 window.Cap。
      const cap = new window.Cap({ apiEndpoint: capEndpoint })
      const result = await cap.solve()
      pushLog('程序化验证完成', maskToken(result.token))

      const verified = await verifyToken(result.token)
      pushLog('程序化服务端校验', JSON.stringify(verified))
      setNotice(verified.success ? 'success' : 'error', verified.success ? '后台验证已通过。' : verified.error || '后台验证失败。')
      cap.reset()
    }
    catch (error) {
      setNotice('error', error instanceof Error ? error.message : '后台验证失败。')
      pushLog('程序化验证错误', error instanceof Error ? error.message : '未知错误')
    }
    finally {
      programmaticButton.disabled = false
      programmaticButton.textContent = '运行程序化验证'
    }
  })
}

function bindWidgetEvents(targetWidget: CapWidgetElement): void {
  // 原生 HTML 示例直接监听 Web Component 事件，事件 detail 中携带 Cap 令牌。
  targetWidget.addEventListener('solve', (event) => {
    const { detail } = event as CapSolveEvent
    token = detail.token
    tokenChip.textContent = maskShortToken(token)
    setNotice('success', 'Cap 令牌已生成，可以提交表单。')
    pushLog('验证完成', maskToken(token))
  })

  targetWidget.addEventListener('progress', (event) => {
    const { detail } = event as unknown as CapProgressEvent
    pushLog('验证进度', `${Math.round(detail.progress)}%`)
  })

  targetWidget.addEventListener('error', (event) => {
    const { detail } = event as unknown as CapErrorEvent
    setNotice('error', detail.message || 'Cap 验证失败。')
    pushLog('验证错误', detail.message || '未知错误')
  })

  targetWidget.addEventListener('reset', () => {
    token = ''
    tokenChip.textContent = '尚未生成令牌'
    pushLog('重置', '组件已重置')
  })
}

function bindFloatingWidgetEvents(targetWidget: CapWidgetElement): void {
  targetWidget.addEventListener('solve', (event) => {
    const { detail } = event as CapSolveEvent
    pushLog('浮动验证完成', maskToken(detail.token))
  })

  targetWidget.addEventListener('progress', (event) => {
    const { detail } = event as unknown as CapProgressEvent
    pushLog('浮动验证进度', `${Math.round(detail.progress)}%`)
  })

  targetWidget.addEventListener('error', (event) => {
    const { detail } = event as unknown as CapErrorEvent
    setNotice('error', detail.message || '浮动验证失败。')
    pushLog('浮动验证错误', detail.message || '未知错误')
  })
}

function bindFloatingButtonEvent(targetButton: HTMLButtonElement): void {
  targetButton.addEventListener('click', async () => {
    const response = targetButton.dataset.capToken

    if (!response) {
      return
    }

    targetButton.removeAttribute('data-cap-token')
    targetButton.removeAttribute('data-cap-progress')
    targetButton.disabled = true
    targetButton.textContent = '校验中'
    setNotice('info', '正在校验浮动模式生成的令牌。')

    try {
      const verified = await verifyToken(response)
      pushLog('浮动服务端校验', JSON.stringify(verified))
      setNotice(verified.success ? 'success' : 'error', verified.success ? '浮动模式验证已通过。' : verified.error || '浮动模式验证失败。')
    }
    catch (error) {
      setNotice('error', error instanceof Error ? error.message : '浮动模式验证失败。')
      pushLog('浮动校验错误', error instanceof Error ? error.message : '未知错误')
    }
    finally {
      floatingWidget.reset()
      targetButton.disabled = false
      targetButton.textContent = '运行浮动验证'
    }
  })
}

function remountWidgets(language: CapWidgetLanguage): void {
  remountVisibleWidget(language)
  remountFloatingWidget(language)
  token = ''
  tokenChip.textContent = '尚未生成令牌'
  setNotice('info', initialNotice)
}

function remountVisibleWidget(language: CapWidgetLanguage): void {
  const nextWidget = document.createElement('cap-widget') as CapWidgetElement

  // Cap 只会在组件初始化时读取 data-cap-lang，因此切换语言时需要重建 Web Component。
  nextWidget.setAttribute('data-cap-widget', '')
  nextWidget.setAttribute('required', '')
  nextWidget.setAttribute('data-cap-api-endpoint', capEndpoint)
  setCapWidgetLanguage(nextWidget, language)

  setCapWidgetCreditsVisibility(widget, true)
  widget.replaceWith(nextWidget)
  widget = nextWidget

  bindWidgetEvents(widget)
  syncCreditsVisibility(widget)
}

function remountFloatingWidget(language: CapWidgetLanguage): void {
  const nextWidget = document.createElement('cap-widget') as CapWidgetElement
  const nextButton = floatingButton.cloneNode(true) as HTMLButtonElement

  // 浮动脚本会把触发按钮和组件实例闭包绑定；重建组件时也要重建按钮。
  nextWidget.id = 'html-floating-cap'
  nextWidget.className = 'floating-widget'
  nextWidget.setAttribute('data-floating-widget', '')
  nextWidget.setAttribute('data-cap-api-endpoint', capEndpoint)
  setCapWidgetLanguage(nextWidget, language)

  nextButton.disabled = false
  nextButton.textContent = '运行浮动验证'
  nextButton.removeAttribute('data-cap-token')
  nextButton.removeAttribute('data-cap-progress')

  setCapWidgetCreditsVisibility(floatingWidget, true)
  floatingWidget.replaceWith(nextWidget)
  floatingButton.replaceWith(nextButton)
  floatingWidget = nextWidget
  floatingButton = nextButton

  bindFloatingWidgetEvents(floatingWidget)
  bindFloatingButtonEvent(floatingButton)
  syncCreditsVisibility(floatingWidget)
}

function syncAllCreditsVisibility(): void {
  syncCreditsVisibility(widget)
  syncCreditsVisibility(floatingWidget)
}

function syncCreditsVisibility(targetWidget: CapWidgetElement): void {
  setCapWidgetCreditsVisibility(targetWidget, creditsToggle.checked)

  // 新组件插入后 shadow DOM 可能还在渲染，下一帧再同步一次可以覆盖 credits 的内联样式。
  requestAnimationFrame(() => {
    if (targetWidget.isConnected) {
      setCapWidgetCreditsVisibility(targetWidget, creditsToggle.checked)
    }
  })
}

async function verifyToken(response: string): Promise<VerifyResult> {
  const result = await fetch('/api/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ response }),
  })
  return result.json() as Promise<VerifyResult>
}

function setNotice(type: 'info' | 'success' | 'error', text: string): void {
  notice.className = `notice shared-notice ${type === 'success' ? 'success' : type === 'error' ? 'error' : ''}`
  notice.textContent = text
}

function pushLog(name: string, detail: string): void {
  const item = document.createElement('article')
  const meta = document.createElement('div')
  const title = document.createElement('span')
  const time = document.createElement('time')
  const message = document.createElement('p')

  item.className = 'log-item'
  meta.className = 'log-meta'
  title.className = 'log-name'
  message.className = 'log-detail'

  title.textContent = name
  time.textContent = new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date())
  message.textContent = detail

  meta.append(title, time)
  item.append(meta, message)
  logList.prepend(item)

  while (logList.children.length > 20) {
    logList.lastElementChild?.remove()
  }
}

function queryRequired<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector)

  if (!element) {
    throw new Error(`Required element ${selector} not found.`)
  }

  return element
}

function setupLanguageSelect(): void {
  for (const option of capWidgetLanguageOptions) {
    languageSelect.add(new Option(option.label, option.value))
  }

  languageSelect.value = defaultCapWidgetLanguage
}

function loadCapWidgetScript(baseUrl: string): Promise<void> {
  return loadCapAssetScript(baseUrl, 'assets/widget.js')
}

function loadCapFloatingScript(baseUrl: string): Promise<void> {
  return loadCapAssetScript(baseUrl, 'assets/floating.js')
}

function loadCapAssetScript(baseUrl: string, assetPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')

    script.src = new URL(assetPath, `${baseUrl}/`).toString()
    script.async = true
    script.addEventListener('load', () => resolve(), { once: true })
    script.addEventListener('error', () => reject(new Error(`无法加载 Cap 静态资源：${script.src}`)), { once: true })

    document.head.append(script)
  })
}

function maskToken(value: string): string {
  if (!value) {
    return '空令牌'
  }
  return `${value.slice(0, 24)}...${value.slice(-12)}`
}

function maskShortToken(value: string): string {
  if (!value) {
    return '空令牌'
  }
  return `${value.slice(0, 18)}...${value.slice(-8)}`
}
