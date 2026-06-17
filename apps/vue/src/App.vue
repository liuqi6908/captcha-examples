<script setup lang="ts">
import type { CapErrorEvent, CapProgressEvent, CapSolveEvent, CapWidget } from 'cap-widget'
import type { CapWidgetLanguage } from '../../../shared/cap-widget-controls'
import Cap from 'cap-widget'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { resolveCapClientConfig } from '../../../shared/cap-client-config'
import {
  capWidgetLanguageOptions,
  defaultCapWidgetLanguage,
  setCapWidgetCreditsVisibility,
} from '../../../shared/cap-widget-controls'
import 'cap-widget/cap-floating.min.js'

const {
  capBaseUrl,
  capEndpoint,
  siteKey,
} = resolveCapClientConfig(import.meta.env)

type NoticeType = 'info' | 'success' | 'error'

interface Notice {
  type: NoticeType
  text: string
}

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

const initialNotice: Notice = { type: 'info', text: '等待 Cap 完成验证。' }

const widgetRef = ref<CapWidget | null>(null)
const floatingWidgetRef = ref<CapWidget | null>(null)
const token = ref('')
const busy = ref(false)
const programmaticBusy = ref(false)
const floatingBusy = ref(false)
const notice = ref<Notice>(initialNotice)
const logs = ref<LogItem[]>([makeLog('就绪', 'Vue 示例已启动')])
const widgetLanguage = ref<CapWidgetLanguage>(defaultCapWidgetLanguage)
const showCredits = ref(true)

const shortToken = computed(() => (token.value ? `${token.value.slice(0, 18)}...${token.value.slice(-8)}` : '尚未生成令牌'))
const noticeClass = computed(() => ({
  success: notice.value.type === 'success',
  error: notice.value.type === 'error',
}))

onMounted(() => {
  syncCreditsVisibility()
})

watch(showCredits, (value) => {
  syncCreditsVisibility(value)
})

watch(widgetLanguage, async () => {
  if (widgetRef.value) {
    setCapWidgetCreditsVisibility(widgetRef.value, true)
  }
  if (floatingWidgetRef.value) {
    setCapWidgetCreditsVisibility(floatingWidgetRef.value, true)
  }

  token.value = ''
  notice.value = initialNotice
  await nextTick()
  syncCreditsVisibility()
})

function handleSolve(event: Event) {
  const { detail } = event as CapSolveEvent
  token.value = detail.token
  notice.value = { type: 'success', text: 'Cap 令牌已生成，可以提交表单。' }
  pushLog('验证完成', maskToken(detail.token))
}

function handleProgress(event: Event) {
  const { detail } = event as CapProgressEvent
  pushLog('验证进度', `${Math.round(detail.progress)}%`)
}

function handleError(event: Event) {
  const { detail } = event as CapErrorEvent
  notice.value = { type: 'error', text: detail.message || 'Cap 验证失败。' }
  pushLog('验证错误', detail.message || '未知错误')
}

function handleReset() {
  token.value = ''
  pushLog('重置', '组件已重置')
}

function handleFloatingSolve(event: Event) {
  const { detail } = event as CapSolveEvent
  pushLog('浮动验证完成', maskToken(detail.token))
}

function handleFloatingProgress(event: Event) {
  const { detail } = event as CapProgressEvent
  pushLog('浮动验证进度', `${Math.round(detail.progress)}%`)
}

function handleFloatingError(event: Event) {
  const { detail } = event as CapErrorEvent
  notice.value = { type: 'error', text: detail.message || '浮动验证失败。' }
  pushLog('浮动验证错误', detail.message || '未知错误')
}

function resetWidget() {
  widgetRef.value?.reset()
  notice.value = initialNotice
}

async function submitForm(event: Event) {
  const form = event.currentTarget

  if (!(form instanceof HTMLFormElement)) {
    return
  }

  const formData = new FormData(form)
  const response = token.value || formData.get('cap-token')

  if (typeof response !== 'string' || !response) {
    notice.value = { type: 'error', text: '请先完成 Cap 验证。' }
    return
  }

  busy.value = true
  const result = await verifyToken(response)
  busy.value = false
  pushLog('服务端校验', JSON.stringify(result))

  if (result.success) {
    notice.value = { type: 'success', text: `服务端校验通过：${formData.get('email')}` }
    widgetRef.value?.reset()
    form.reset()
    token.value = ''
  }
  else {
    notice.value = { type: 'error', text: result.error || '服务端校验失败，令牌可能已被使用。' }
  }
}

async function solveProgrammatically() {
  programmaticBusy.value = true
  notice.value = { type: 'info', text: '正在通过程序化模式获取令牌。' }

  try {
    // 程序化模式不展示控件，适合保护按钮点击、后台动作等轻交互场景。
    const cap = new Cap({ apiEndpoint: capEndpoint })
    const result = await cap.solve()
    pushLog('程序化验证完成', maskToken(result.token))

    const verified = await verifyToken(result.token)
    pushLog('程序化服务端校验', JSON.stringify(verified))
    notice.value = {
      type: verified.success ? 'success' : 'error',
      text: verified.success ? '后台验证已通过。' : verified.error || '后台验证失败。',
    }
    cap.reset()
  }
  catch (error) {
    notice.value = { type: 'error', text: error instanceof Error ? error.message : '后台验证失败。' }
    pushLog('程序化验证错误', error instanceof Error ? error.message : '未知错误')
  }
  finally {
    programmaticBusy.value = false
  }
}

async function verifyFloating(event: Event) {
  const button = event.currentTarget

  if (!(button instanceof HTMLButtonElement)) {
    return
  }

  const response = button.dataset.capToken

  if (!response) {
    return
  }

  button.removeAttribute('data-cap-token')
  button.removeAttribute('data-cap-progress')
  floatingBusy.value = true
  notice.value = { type: 'info', text: '正在校验浮动模式生成的令牌。' }

  try {
    const verified = await verifyToken(response)
    pushLog('浮动服务端校验', JSON.stringify(verified))
    notice.value = {
      type: verified.success ? 'success' : 'error',
      text: verified.success ? '浮动模式验证已通过。' : verified.error || '浮动模式验证失败。',
    }
  }
  catch (error) {
    notice.value = { type: 'error', text: error instanceof Error ? error.message : '浮动模式验证失败。' }
    pushLog('浮动校验错误', error instanceof Error ? error.message : '未知错误')
  }
  finally {
    floatingWidgetRef.value?.reset()
    floatingBusy.value = false
  }
}

function syncCreditsVisibility(value = showCredits.value): void {
  for (const widget of [widgetRef.value, floatingWidgetRef.value]) {
    if (widget) {
      setCapWidgetCreditsVisibility(widget, value)
    }
  }
}

async function verifyToken(response: string): Promise<VerifyResult> {
  const result = await fetch('/api/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ response }),
  })
  return result.json() as Promise<VerifyResult>
}

function pushLog(name: string, detail: string): void {
  logs.value = [makeLog(name, detail), ...logs.value].slice(0, 20)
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
</script>

<template>
  <main class="demo-page">
    <div class="demo-layout">
      <header class="demo-header">
        <div>
          <p class="eyebrow">
            Vue + Cap 组件
          </p>
          <h1>Vue 接入 Cap 验证码</h1>
          <p class="subtitle">
            本示例通过 pnpm 安装 `cap-widget`，使用可见组件、浮动模式和程序化模式三种接入方式。
          </p>
        </div>
        <div class="status-strip" aria-label="Cap 配置">
          <div class="status-row">
            <span>框架</span>
            <strong>Vue</strong>
          </div>
          <div class="status-row">
            <span>站点密钥</span>
            <strong>{{ siteKey }}</strong>
          </div>
          <div class="status-row">
            <span>Cap 服务地址</span>
            <strong>{{ capBaseUrl }}</strong>
          </div>
        </div>
      </header>

      <section class="demo-grid">
        <div class="panel">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">
                表单验证
              </h2>
              <p class="panel-copy">
                Cap 令牌在浏览器生成，提交后由 Vite 中间件调用本地服务端校验接口。
              </p>
            </div>
            <span class="badge">可见组件</span>
          </div>

          <form class="demo-form" @submit.prevent="submitForm">
            <div class="field-grid">
              <label class="field">
                <span>邮箱</span>
                <input name="email" type="email" value="demo@example.com" required>
              </label>
              <label class="field">
                <span>主题</span>
                <input name="subject" value="Vue Cap 示例" required>
              </label>
              <label class="field full">
                <span>内容</span>
                <textarea name="message" required>这是一条受 Cap 保护的本地表单提交。</textarea>
              </label>
            </div>

            <div class="widget-controls">
              <label class="control-field">
                <span>组件语言</span>
                <select v-model="widgetLanguage">
                  <option v-for="option in capWidgetLanguageOptions" :key="option.value" :value="option.value">
                    {{ option.label }}
                  </option>
                </select>
              </label>
              <label class="switch-field">
                <span>显示署名</span>
                <input v-model="showCredits" type="checkbox">
                <span class="switch-track" aria-hidden="true" />
              </label>
            </div>

            <div class="widget-wrap">
              <cap-widget
                :key="widgetLanguage"
                ref="widgetRef"
                required
                :data-cap-api-endpoint="capEndpoint"
                :data-cap-lang="widgetLanguage"
                @solve="handleSolve"
                @progress="handleProgress"
                @error="handleError"
                @reset="handleReset"
              />
              <span class="token-chip">{{ shortToken }}</span>
            </div>

            <div class="actions">
              <button class="button" type="submit" :disabled="busy">
                {{ busy ? "校验中" : "提交并校验" }}
              </button>
              <button class="button secondary" type="button" @click="resetWidget">
                重置组件
              </button>
            </div>
          </form>

          <div class="notice shared-notice" :class="noticeClass">
            {{ notice.text }}
          </div>

          <div :key="`floating-${widgetLanguage}`" class="mode-box">
            <div>
              <h3 class="panel-title">
                浮动模式验证
              </h3>
              <p class="panel-copy">
                点击按钮后由 `cap-floating` 弹出组件，令牌生成后继续执行服务端校验。
              </p>
            </div>
            <button
              class="button secondary"
              type="button"
              data-cap-floating="#vue-floating-cap"
              data-cap-floating-position="bottom"
              :disabled="floatingBusy"
              @click="verifyFloating"
            >
              {{ floatingBusy ? "校验中" : "运行浮动验证" }}
            </button>
            <cap-widget
              id="vue-floating-cap"
              ref="floatingWidgetRef"
              class="floating-widget"
              :data-cap-api-endpoint="capEndpoint"
              :data-cap-lang="widgetLanguage"
              @solve="handleFloatingSolve"
              @progress="handleFloatingProgress"
              @error="handleFloatingError"
            />
          </div>

          <div class="mode-box">
            <div>
              <h3 class="panel-title">
                后台动作验证
              </h3>
              <p class="panel-copy">
                不渲染可见组件，点击后直接调用 `new Cap().solve()` 并进行服务端校验。
              </p>
            </div>
            <button class="button secondary" type="button" :disabled="programmaticBusy" @click="solveProgrammatically">
              {{ programmaticBusy ? "处理中" : "运行程序化验证" }}
            </button>
          </div>
        </div>

        <aside class="panel event-log">
          <div>
            <h2 class="panel-title">
              事件日志
            </h2>
            <p class="panel-copy">
              验证完成、验证进度、验证错误、服务端校验的最新状态。
            </p>
          </div>
          <div class="log-list">
            <article v-for="log in logs" :key="log.id" class="log-item">
              <div class="log-meta">
                <span class="log-name">{{ log.name }}</span>
                <time>{{ log.time }}</time>
              </div>
              <p class="log-detail">
                {{ log.detail }}
              </p>
            </article>
          </div>
        </aside>
      </section>
    </div>
  </main>
</template>
