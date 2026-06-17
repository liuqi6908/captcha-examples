export const capWidgetLanguageOptions = [
  { label: '中文', value: 'zh-cn' },
  { label: 'English', value: 'en' },
  { label: 'Español', value: 'es' },
  { label: 'हिन्दी', value: 'hi' },
  { label: 'العربية', value: 'ar' },
  { label: 'Português', value: 'pt' },
  { label: 'Русский', value: 'ru' },
  { label: '日本語', value: 'ja' },
  { label: 'Deutsch', value: 'de' },
  { label: 'Français', value: 'fr' },
] as const

export type CapWidgetLanguage = typeof capWidgetLanguageOptions[number]['value']

const creditObserverMap = new WeakMap<HTMLElement, MutationObserver>()

export const defaultCapWidgetLanguage: CapWidgetLanguage = 'zh-cn'

export function normalizeCapWidgetLanguage(value: string): CapWidgetLanguage {
  return capWidgetLanguageOptions.some(option => option.value === value)
    ? value as CapWidgetLanguage
    : defaultCapWidgetLanguage
}

export function setCapWidgetLanguage(widget: HTMLElement, language: CapWidgetLanguage): void {
  // cap-widget 只在初始化阶段读取语言属性；运行时切换时应重建组件实例。
  widget.setAttribute('data-cap-lang', language)
}

export function setCapWidgetCreditsVisibility(widget: HTMLElement, visible: boolean): void {
  creditObserverMap.get(widget)?.disconnect()
  creditObserverMap.delete(widget)

  if (visible) {
    resetCreditsStyle(widget)
    return
  }

  hideCredits(widget)

  // Cap 会在 solve 时重新写入 credits 的内联样式；监听 shadow DOM 后再应用一次隐藏样式。
  const shadowRoot = widget.shadowRoot
  if (!shadowRoot) {
    return
  }

  const observer = new MutationObserver(() => hideCredits(widget))
  observer.observe(shadowRoot, {
    attributeFilter: ['style', 'class'],
    attributes: true,
    childList: true,
    subtree: true,
  })
  creditObserverMap.set(widget, observer)
}

function getCreditsElement(widget: HTMLElement): HTMLElement | null {
  return widget.shadowRoot?.querySelector<HTMLElement>('.credits') ?? null
}

function hideCredits(widget: HTMLElement): void {
  const credits = getCreditsElement(widget)

  if (!credits) {
    return
  }

  credits.style.setProperty('display', 'none', 'important')
  credits.style.setProperty('visibility', 'hidden', 'important')
  credits.style.setProperty('opacity', '0', 'important')
  credits.style.setProperty('pointer-events', 'none', 'important')
  credits.style.setProperty('min-width', '0', 'important')
  credits.style.setProperty('min-height', '0', 'important')
  credits.style.setProperty('padding', '0', 'important')
}

function resetCreditsStyle(widget: HTMLElement): void {
  const credits = getCreditsElement(widget)

  if (!credits) {
    return
  }

  for (const property of ['display', 'visibility', 'opacity', 'pointer-events', 'min-width', 'min-height', 'padding']) {
    credits.style.removeProperty(property)
  }
}
