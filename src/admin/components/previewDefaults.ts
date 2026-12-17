import { fontName, px, type TextDefaults } from '@/lib/textDefaults'
import { FONT_VARS } from '@/lib/textStyle'

// 只复制影响排版的规则和节点层级，不载入页面内容、图片、字体文件或脚本。
// 不复制 data-ts，才能取得清空当前字段样式后的值。整页共用一次测量。
function typographyRules(rules: CSSRuleList): string {
  return Array.from(rules, (rule) => {
    if (rule.type === CSSRule.MEDIA_RULE) {
      const media = rule as CSSMediaRule
      return `@media ${media.conditionText}{${typographyRules(media.cssRules)}}`
    }
    if (rule.type !== CSSRule.STYLE_RULE) return ''
    const { selectorText, style } = rule as CSSStyleRule
    const props = Array.from(style).filter((key) => /^(?:--|font|color$|opacity$)/.test(key))
      .map((key) => `${key}:${style.getPropertyValue(key)}${style.getPropertyPriority(key) ? ' !important' : ''}`)
    return props.length ? `${selectorText}{${props.join(';')}}` : ''
  }).join('')
}

export function previewDefaults(source: Document, doc: string) {
  const prefix = doc + '#'
  const defaults = new Map<string, TextDefaults>()
  const fields = source.querySelectorAll<HTMLElement>(`[data-locate^="${CSS.escape(prefix)}"]`)
  if (!fields.length) return defaults

  const frame = document.createElement('iframe')
  frame.tabIndex = -1
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;top:0;left:0;width:1440px;height:1px;visibility:hidden;pointer-events:none;border:0'
  document.body.append(frame)
  try {
    const target = frame.contentDocument!
    const css = target.createElement('style')
    for (const sheet of Array.from(source.styleSheets)) {
      if (sheet.href && new URL(sheet.href).origin !== location.origin) continue
      if ((sheet.ownerNode as Element | null)?.hasAttribute('data-text-styles')) continue
      css.textContent += typographyRules(sheet.cssRules)
    }
    target.head.append(css)
    const root = target.documentElement
    root.style.cssText = source.documentElement.style.cssText
    // 使用可读的字体名代替 Next.js 生成的内部字体名。
    for (const [key, variable] of Object.entries(FONT_VARS)) root.style.setProperty(variable, `"${fontName(key)}"`)

    const copies = new Map<Element, HTMLElement>([[source.body, target.body], [source.documentElement, root]])
    function copy(el: Element): HTMLElement {
      const existing = copies.get(el)
      if (existing) return existing
      const tag = /^(main|section|header|footer|nav|article|aside|div|span|h[1-6]|a|p|ul|ol|li|b|strong|label|button|dt|dd|figcaption|summary|form|input|textarea|select|option)$/.test(el.localName) ? el.localName : 'div'
      const node = target.createElement(tag)
      node.className = el.getAttribute('class') ?? ''
      if (tag === 'input') node.setAttribute('type', el.getAttribute('type') ?? 'text')
      const style = (el as HTMLElement).style
      for (const name of Array.from(style)) {
        if (name.startsWith('--')) node.style.setProperty(name, style.getPropertyValue(name))
      }
      copy(el.parentElement!).append(node)
      copies.set(el, node)
      return node
    }
    const items = new Map<string, { node: HTMLElement; pseudo?: '::placeholder' }>()
    for (const field of fields) {
      const key = field.dataset.locate!.slice(prefix.length)
      if (items.has(key)) continue
      const node = copy(field)
      const pseudo = field.dataset.locatePseudo === 'placeholder' ? '::placeholder' : undefined
      if (pseudo) node.setAttribute('placeholder', ' ')
      items.set(key, { node, pseudo })
    }
    const win = frame.contentWindow!
    for (const [path, { node, pseudo }] of items) {
      const style = win.getComputedStyle(node, pseudo)
      const rgb = style.color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
      if (!rgb) continue
      const size = px(parseFloat(style.fontSize))
      defaults.set(path, {
        size, sizeMobile: size,
        font: style.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
        weight: Number(style.fontWeight),
        color: '#' + rgb.slice(1).map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase(),
        opacity: Math.round(Number(style.opacity) * 100),
      })
    }
    frame.style.width = '390px'
    for (const [path, values] of defaults) {
      const { node, pseudo } = items.get(path)!
      values.sizeMobile = px(parseFloat(win.getComputedStyle(node, pseudo).fontSize))
    }
    return defaults
  } finally {
    frame.remove()
  }
}
