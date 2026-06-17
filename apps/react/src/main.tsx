import type { CapErrorEvent, CapProgressEvent, CapSolveEvent, CapWidget } from 'cap-widget'
import type { Dispatch, FormEvent, MouseEvent as ReactMouseEvent, SetStateAction } from 'react'
import type { CapWidgetLanguage } from '../../../shared/cap-widget-controls'
import Cap from 'cap-widget'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { resolveCapClientConfig } from '../../../shared/cap-client-config'
import {
  capWidgetLanguageOptions,
  defaultCapWidgetLanguage,
  normalizeCapWidgetLanguage,
  setCapWidgetCreditsVisibility,
} from '../../../shared/cap-widget-controls'
import 'cap-widget/cap-floating.min.js'
import '../../../shared/demo.css'

const {
  capBaseUrl: CAP_BASE_URL,
  capEndpoint: CAP_ENDPOINT,
  siteKey: SITE_KEY,
} = resolveCapClientConfig(import.meta.env)

type NoticeType = 'info' | 'success' | 'error'

interface Notice {
  type: NoticeType
  text: string
}

const initialNotice: Notice = { type: 'info', text: '等待 Cap 完成验证。' }

interface LogItem {
  id: string
  name: string
  detail: string
  time: string
}

interface VerifyResult {
  success: boolean
  error?: string
  [key: string]: unknown
}

export function App() {
  const widgetRef = useRef<CapWidget | null>(null)
  const floatingWidgetRef = useRef<CapWidget | null>(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [programmaticBusy, setProgrammaticBusy] = useState(false)
  const [floatingBusy, setFloatingBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>(initialNotice)
  const [logs, setLogs] = useState<LogItem[]>(() => [makeLog('就绪', 'React 示例已启动')])
  const [widgetLanguage, setWidgetLanguage] = useState<CapWidgetLanguage>(defaultCapWidgetLanguage)
  const [showCredits, setShowCredits] = useState(true)

  const shortToken = useMemo(() => (token ? `${token.slice(0, 18)}...${token.slice(-8)}` : '尚未生成令牌'), [token])

  useEffect(() => {
    const widget = widgetRef.current
    if (!widget) {
      return undefined
    }

    // 可见组件的事件是接入 Cap 的核心：solve 事件只负责拿令牌，真正放行交给服务端校验。
    const handleSolve = (event: CapSolveEvent) => {
      setToken(event.detail.token)
      setNotice({ type: 'success', text: 'Cap 令牌已生成，可以提交表单。' })
      pushLog(setLogs, '验证完成', maskToken(event.detail.token))
    }
    const handleProgress = (event: CapProgressEvent) => {
      pushLog(setLogs, '验证进度', `${Math.round(event.detail.progress)}%`)
    }
    const handleError = (event: CapErrorEvent) => {
      setNotice({ type: 'error', text: event.detail.message || 'Cap 验证失败。' })
      pushLog(setLogs, '验证错误', event.detail.message || '未知错误')
    }
    const handleReset = () => {
      setToken('')
      pushLog(setLogs, '重置', '组件已重置')
    }

    widget.addEventListener('solve', handleSolve)
    widget.addEventListener('progress', handleProgress)
    widget.addEventListener('error', handleError)
    widget.addEventListener('reset', handleReset)

    return () => {
      widget.removeEventListener('solve', handleSolve)
      widget.removeEventListener('progress', handleProgress)
      widget.removeEventListener('error', handleError)
      widget.removeEventListener('reset', handleReset)
    }
  }, [widgetLanguage])

  useEffect(() => {
    const widgets = [widgetRef.current, floatingWidgetRef.current].filter((item): item is CapWidget => Boolean(item))

    if (widgets.length === 0) {
      return undefined
    }

    widgets.forEach(widget => setCapWidgetCreditsVisibility(widget, showCredits))

    return () => widgets.forEach(widget => setCapWidgetCreditsVisibility(widget, true))
  }, [showCredits, widgetLanguage])

  useEffect(() => {
    const widget = floatingWidgetRef.current

    if (!widget) {
      return undefined
    }

    const handleSolve = (event: CapSolveEvent) => {
      pushLog(setLogs, '浮动验证完成', maskToken(event.detail.token))
    }
    const handleProgress = (event: CapProgressEvent) => {
      pushLog(setLogs, '浮动验证进度', `${Math.round(event.detail.progress)}%`)
    }
    const handleError = (event: CapErrorEvent) => {
      setNotice({ type: 'error', text: event.detail.message || '浮动验证失败。' })
      pushLog(setLogs, '浮动验证错误', event.detail.message || '未知错误')
    }

    widget.addEventListener('solve', handleSolve)
    widget.addEventListener('progress', handleProgress)
    widget.addEventListener('error', handleError)

    return () => {
      widget.removeEventListener('solve', handleSolve)
      widget.removeEventListener('progress', handleProgress)
      widget.removeEventListener('error', handleError)
    }
  }, [widgetLanguage])

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const response = token || formData.get('cap-token')

    if (typeof response !== 'string' || !response) {
      setNotice({ type: 'error', text: '请先完成 Cap 验证。' })
      return
    }

    setBusy(true)
    const result = await verifyToken(response)
    setBusy(false)
    pushLog(setLogs, '服务端校验', JSON.stringify(result))

    if (result.success) {
      setNotice({ type: 'success', text: `服务端校验通过：${formData.get('email')}` })
      widgetRef.current?.reset()
      form.reset()
      setToken('')
    }
    else {
      setNotice({ type: 'error', text: result.error || '服务端校验失败，令牌可能已被使用。' })
    }
  }

  async function solveProgrammatically() {
    setProgrammaticBusy(true)
    setNotice({ type: 'info', text: '正在通过程序化模式获取令牌。' })

    try {
      // 程序化模式适合保护后台动作、按钮点击等不方便展示可见组件的场景。
      const cap = new Cap({ apiEndpoint: CAP_ENDPOINT })
      const result = await cap.solve()
      pushLog(setLogs, '程序化验证完成', maskToken(result.token))

      const verified = await verifyToken(result.token)
      pushLog(setLogs, '程序化服务端校验', JSON.stringify(verified))
      setNotice({
        type: verified.success ? 'success' : 'error',
        text: verified.success ? '后台验证已通过。' : verified.error || '后台验证失败。',
      })
      cap.reset()
    }
    catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : '后台验证失败。' })
      pushLog(setLogs, '程序化验证错误', error instanceof Error ? error.message : '未知错误')
    }
    finally {
      setProgrammaticBusy(false)
    }
  }

  async function verifyFloating(event: ReactMouseEvent<HTMLButtonElement>) {
    const button = event.currentTarget
    const response = button.dataset.capToken

    if (!response) {
      return
    }

    button.removeAttribute('data-cap-token')
    button.removeAttribute('data-cap-progress')
    setFloatingBusy(true)
    setNotice({ type: 'info', text: '正在校验浮动模式生成的令牌。' })

    try {
      const verified = await verifyToken(response)
      pushLog(setLogs, '浮动服务端校验', JSON.stringify(verified))
      setNotice({
        type: verified.success ? 'success' : 'error',
        text: verified.success ? '浮动模式验证已通过。' : verified.error || '浮动模式验证失败。',
      })
    }
    catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : '浮动模式验证失败。' })
      pushLog(setLogs, '浮动校验错误', error instanceof Error ? error.message : '未知错误')
    }
    finally {
      floatingWidgetRef.current?.reset()
      setFloatingBusy(false)
    }
  }

  function resetWidget() {
    widgetRef.current?.reset()
    setNotice(initialNotice)
  }

  function changeWidgetLanguage(value: string) {
    setWidgetLanguage(normalizeCapWidgetLanguage(value))
    setToken('')
    setNotice(initialNotice)
  }

  return (
    <main className="demo-page">
      <div className="demo-layout">
        <header className="demo-header">
          <div>
            <p className="eyebrow">React + Cap 组件</p>
            <h1>React 接入 Cap 验证码</h1>
            <p className="subtitle">本示例通过 pnpm 安装 `cap-widget`，使用可见组件、浮动模式和程序化模式三种接入方式。</p>
          </div>
          <StatusStrip framework="React" />
        </header>

        <section className="demo-grid">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">表单验证</h2>
                <p className="panel-copy">Cap 令牌在浏览器生成，提交后由 Vite 中间件调用本地服务端校验接口。</p>
              </div>
              <span className="badge">可见组件</span>
            </div>

            <form className="demo-form" onSubmit={submitForm}>
              <div className="field-grid">
                <label className="field">
                  <span>邮箱</span>
                  <input name="email" type="email" defaultValue="demo@example.com" required />
                </label>
                <label className="field">
                  <span>主题</span>
                  <input name="subject" defaultValue="React Cap 示例" required />
                </label>
                <label className="field full">
                  <span>内容</span>
                  <textarea name="message" defaultValue="这是一条受 Cap 保护的本地表单提交。" required />
                </label>
              </div>

              <div className="widget-controls">
                <label className="control-field">
                  <span>组件语言</span>
                  <select value={widgetLanguage} onChange={event => changeWidgetLanguage(event.currentTarget.value)}>
                    {capWidgetLanguageOptions.map(option => (
                      <option value={option.value} key={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className="switch-field">
                  <span>显示署名</span>
                  <input type="checkbox" checked={showCredits} onChange={event => setShowCredits(event.currentTarget.checked)} />
                  <span className="switch-track" aria-hidden="true"></span>
                </label>
              </div>

              <div className="widget-wrap">
                <cap-widget
                  key={widgetLanguage}
                  ref={widgetRef}
                  required
                  data-cap-api-endpoint={CAP_ENDPOINT}
                  data-cap-lang={widgetLanguage}
                />
                <span className="token-chip">{shortToken}</span>
              </div>

              <div className="actions">
                <button className="button" type="submit" disabled={busy}>
                  {busy ? '校验中' : '提交并校验'}
                </button>
                <button className="button secondary" type="button" onClick={resetWidget}>
                  重置组件
                </button>
              </div>
            </form>

            <div className={`notice shared-notice ${notice.type === 'success' ? 'success' : notice.type === 'error' ? 'error' : ''}`}>
              {notice.text}
            </div>

            <div className="mode-box" key={`floating-${widgetLanguage}`}>
              <div>
                <h3 className="panel-title">浮动模式验证</h3>
                <p className="panel-copy">点击按钮后由 `cap-floating` 弹出组件，令牌生成后继续执行服务端校验。</p>
              </div>
              <button
                className="button secondary"
                type="button"
                data-cap-floating="#react-floating-cap"
                data-cap-floating-position="bottom"
                disabled={floatingBusy}
                onClick={verifyFloating}
              >
                {floatingBusy ? '校验中' : '运行浮动验证'}
              </button>
              <cap-widget
                id="react-floating-cap"
                ref={floatingWidgetRef}
                className="floating-widget"
                data-cap-api-endpoint={CAP_ENDPOINT}
                data-cap-lang={widgetLanguage}
              />
            </div>

            <div className="mode-box">
              <div>
                <h3 className="panel-title">后台动作验证</h3>
                <p className="panel-copy">不渲染可见组件，点击后直接调用 `new Cap().solve()` 并进行服务端校验。</p>
              </div>
              <button className="button secondary" type="button" onClick={solveProgrammatically} disabled={programmaticBusy}>
                {programmaticBusy ? '处理中' : '运行程序化验证'}
              </button>
            </div>
          </div>

          <EventLog logs={logs} />
        </section>
      </div>
    </main>
  )
}

export function StatusStrip({ framework }: { framework: string }) {
  return (
    <div className="status-strip" aria-label="Cap 配置">
      <div className="status-row">
        <span>框架</span>
        <strong>{framework}</strong>
      </div>
      <div className="status-row">
        <span>站点密钥</span>
        <strong>{SITE_KEY}</strong>
      </div>
      <div className="status-row">
        <span>Cap 服务地址</span>
        <strong>{CAP_BASE_URL}</strong>
      </div>
    </div>
  )
}

export function EventLog({ logs }: { logs: LogItem[] }) {
  return (
    <aside className="panel event-log">
      <div>
        <h2 className="panel-title">事件日志</h2>
        <p className="panel-copy">验证完成、验证进度、验证错误、服务端校验的最新状态。</p>
      </div>
      <div className="log-list">
        {logs.map(log => (
          <article className="log-item" key={log.id}>
            <div className="log-meta">
              <span className="log-name">{log.name}</span>
              <time>{log.time}</time>
            </div>
            <p className="log-detail">{log.detail}</p>
          </article>
        ))}
      </div>
    </aside>
  )
}

async function verifyToken(response: string): Promise<VerifyResult> {
  const result = await fetch('/api/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ response }),
  })
  return result.json() as Promise<VerifyResult>
}

function pushLog(setLogs: Dispatch<SetStateAction<LogItem[]>>, name: string, detail: string): void {
  setLogs(logs => [makeLog(name, detail), ...logs].slice(0, 20))
}

function makeLog(name: string, detail: string): LogItem {
  return {
    id: crypto.randomUUID(),
    name,
    detail,
    time: new Intl.DateTimeFormat('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date()),
  }
}

function maskToken(value: string): string {
  if (!value) {
    return '空令牌'
  }
  return `${value.slice(0, 24)}...${value.slice(-12)}`
}

const root = document.getElementById('root')

if (!root) {
  throw new Error('React root element #root not found.')
}

createRoot(root).render(<App />)
