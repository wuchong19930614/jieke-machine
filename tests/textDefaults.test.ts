import { describe, expect, it } from 'vitest'

import { displayTextStyle, fontAdjustment, themeReference } from '@/lib/textDefaults'

describe('后台文字样式默认参数', () => {
  it('保留首页实际的手机断点、字号和透明度', () => {
    expect(themeReference({ bodyFont: 'system' }, 'productLines.subtitle', true)).toEqual({
      size: 14, sizeMobile: 14, opacity: 84, weight: 400, color: '#142B42', font: 'Arial',
    })
    expect(themeReference({}, 'textLevels.pageTitle')).toMatchObject({ size: 34.02, sizeMobile: 28.98 })
    expect(themeReference({}, 'aboutIntro.summary', true)).toMatchObject({ size: 15.4, sizeMobile: 15.4 })
    expect(themeReference({}, 'productLines.title', true)).toMatchObject({ size: 48, sizeMobile: 32, weight: 700 })
    expect(themeReference({}, 'banners.slides.2.subtitle', true)).toMatchObject({ opacity: 92, color: '#FFFFFF' })
  })

  it('主题层级合并、自定义局部覆盖和清空不会修改源值', () => {
    const theme = { baseFontSize: 16, textLevels: { bodyStyle: { size: 20, font: 'inter', color: '#112233' } } }
    const defaults = themeReference(theme, 'productLines.subtitle', true)
    expect(defaults).toMatchObject({ size: 22, sizeMobile: 19, font: 'Inter', color: '#112233', opacity: 84 })
    const value = Object.freeze({ size: 10, weight: 700 })
    expect(displayTextStyle(defaults, value, fontAdjustment(theme))).toMatchObject({ size: 12, sizeMobile: 12, weight: 700 })
    expect(displayTextStyle(defaults, { sizeMobile: 18 }, 2)).toMatchObject({ size: 22, sizeMobile: 20 })
    expect(displayTextStyle(defaults, null, 2)).toEqual(defaults)
    expect(themeReference(theme, 'textLevels.body')).toMatchObject({ size: 16, sizeMobile: 16, font: 'Barlow' })
  })

  it('独立的手机字号、深色横幅和导航不误用正文的级别颜色和字号', () => {
    const theme = { textLevels: { bodyStyle: { size: 30, sizeMobile: 13, color: '#FF0000' } } }
    expect(themeReference(theme, 'banners.slides.0.subtitle', true)).toMatchObject({ size: 30, sizeMobile: 13, color: '#FFFFFF' })
    expect(themeReference(theme, 'navLabels.default')).toMatchObject({ size: 12, sizeMobile: 12, weight: 600 })
    expect(themeReference(theme, 'breadcrumbLayout.font')).toMatchObject({ size: 30, sizeMobile: 13 })
  })
})
