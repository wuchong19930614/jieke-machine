import type { Theme } from '@/payload-types'

import { PALETTES, QUOTE_COLORS, TEXT_STYLE_FONTS } from './constants'
import { baseFontSize, DEFAULT_BASE_FONT_SIZE, fontScale } from './fontSize'
import { cleanTextStyle, mobileTextSize } from './textStyle'

export type TextDefaults = { size: number; sizeMobile: number; font: string; weight: number; color: string; opacity: number }
export const fontName = (key: string) => TEXT_STYLE_FONTS.find((f) => f.value === key)?.label ?? key
export const px = (value: number) => Number(value.toFixed(2))

export function fontAdjustment(theme: Partial<Theme>) {
  return theme.baseFontSize == null ? 0 : baseFontSize(theme.baseFontSize, theme.fontScale) - DEFAULT_BASE_FONT_SIZE
}

// 只用于展示。不要把继承值写回字段，否则下次修改主题会失效。
export function displayTextStyle(base: TextDefaults, value: unknown, adjustment: number): TextDefaults {
  const style = cleanTextStyle(value) ?? {}
  const actual = (size: number | undefined, fallback: number) => size ? Math.max(8, size + adjustment) : fallback
  return {
    size: actual(style.size, base.size),
    sizeMobile: actual(mobileTextSize(style), base.sizeMobile),
    font: style.font ? fontName(style.font) : base.font,
    color: style.color ?? base.color,
    weight: style.weight ?? base.weight,
    opacity: style.opacity ?? base.opacity,
  }
}

type Level = 'pageTitle' | 'sectionTitle' | 'kicker' | 'body' | 'button'
function textLevel(path: string): Level {
  if (/button|whatsappText/i.test(path)) return 'button'
  if (/kicker$/i.test(path)) return 'kicker'
  if (/^banners\.slides\.\d+\.title$|^(?:textLevels\.pageTitle|pageTitle|name|title|header\.title)$/.test(path)) return 'pageTitle'
  if (!/subtitle$/i.test(path) && /title$/i.test(path)) return 'sectionTitle'
  return 'body'
}

// 未开启预览、尚未录入的文字没有可量取的节点。按对应文字级别给出参考值，
// 预览可用时优先用所在位置的实际 CSS（含响应式字号、深色背景、局部样式）。
export function themeReference(theme: Partial<Theme>, path: string, home = false): TextDefaults {
  const level = textLevel(path)
  const palette = PALETTES[theme.palette ?? 'industrial-blue'] ?? PALETTES['industrial-blue']
  const scale = fontScale(theme.baseFontSize, theme.fontScale)
  const heading = level === 'pageTitle' || level === 'sectionTitle' || level === 'kicker'
  const banner = home && path.startsWith('banners.')
  const nav = path.startsWith('navLabels.')
  const quote = home && path.startsWith('inquiry.')
  const textLink = home && (path === 'featuredCases.allButton' || path === 'guides.buttonText')
  const sizes: Record<Level, [number, number]> = {
    pageTitle: banner ? [48, 29.25] : /^(title|header\.title)$/.test(path) ? [52, 29.6] : [14 * 2.43, 14 * 2.07],
    sectionTitle: quote ? [21, 21] : home ? [48, 32] : [14 * 1.64, 14 * 1.64],
    kicker: [14 * .79, 14 * .79],
    body: banner ? [14 * 1.07, 14 * 1.07] : quote ? [14 * .86, 14 * .86] : [14, 14],
    button: textLink ? [14 * .86, 14 * .86] : [14, 14],
  }
  const [desktop, mobile] = nav ? [12, 12] : path.startsWith('breadcrumbLayout.') ? sizes.kicker
    : home && path === 'aboutIntro.summary' ? [15.4, 15.4] : sizes[level]
  const accent = QUOTE_COLORS[theme.quoteButtonColor ?? 'orange']?.value ?? QUOTE_COLORS.orange.value
  let color: string = palette.ink
  if (textLink) color = path === 'featuredCases.allButton' ? palette.brandInk : accent
  else if (level === 'button') color = banner || (quote && path === 'inquiry.buttonText') ? '#123c39' : '#ffffff'
  else if (level === 'kicker') color = banner ? '#ffd2bd' : accent
  else if (banner || quote) color = '#ffffff'
  const weight = path === 'aboutIntro.buttonText' ? 400 : nav || level === 'button' || level === 'kicker' ? 600 : heading ? 700 : 400
  const base = {
    size: px(desktop * scale),
    sizeMobile: px(mobile * scale),
    font: fontName(heading ? theme.headingFont ?? 'barlow-condensed' : theme.bodyFont ?? 'barlow'),
    weight: theme.fontWeight === 'bold' ? 700 : theme.fontWeight === 'regular' ? 400 : weight,
    color: color.toUpperCase(),
    opacity: quote && level === 'body' ? 75 : banner && level === 'body' ? 92 : home && path.endsWith('.subtitle') ? 84 : 100,
  }
  // 主题编辑器显示清空本级后的参考值，不能把本级已有设置当作默认值。
  if (nav || path.startsWith('textLevels.')) return base
  const levelStyle = cleanTextStyle(theme.textLevels?.[`${level}Style`]) ?? {}
  return displayTextStyle(base, { ...levelStyle, opacity: undefined, color: banner || quote ? undefined : levelStyle.color }, fontAdjustment(theme))
}
