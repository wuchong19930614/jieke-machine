import { describe, expect, it } from 'vitest'

import { collectTextStyles, isInquiryPlaceholderText, textStyleCss, textStyleSelector } from '@/lib/textStyle'

describe('form placeholder typography', () => {
  it('targets only editable input and textarea hints, not native select options or unrelated text', () => {
    const doc = 'global:site-settings'
    expect(['name', 'email', 'phone', 'company', 'product', 'productPage', 'requirements'].every(key =>
      isInquiryPlaceholderText(doc, `formTexts.${key}Placeholder`))).toBe(true)
    expect(isInquiryPlaceholderText(doc, 'formTexts.countryPlaceholder')).toBe(false)
    expect(isInquiryPlaceholderText(doc, 'formTexts.requirementsLabel')).toBe(false)
    expect(isInquiryPlaceholderText('global:home-page', 'formTexts.namePlaceholder')).toBe(false)
  })

  it('generates matching desktop and mobile CSS only for the placeholder pseudo-element', () => {
    const selector = textStyleSelector('sample', true)
    const css = textStyleCss(selector, { size: 24, sizeMobile: 18, color: '#005588', weight: 700 })
    expect(selector).toBe('[data-ts-placeholder="sample"]'.repeat(5) + '::placeholder')
    expect(css).toContain(`${selector}{font-size:max(8px, calc(24px + var(--font-size-adjustment, 0px)))`)
    expect(css).toContain(`@media (max-width:767px){${selector}{font-size:max(8px, calc(18px + var(--font-size-adjustment, 0px)))`)
    expect(css).not.toContain(textStyleSelector('sample'))
    expect(collectTextStyles({ formTexts: { namePlaceholder: 'Your name', namePlaceholderStyle: null } })).toEqual({})
    expect(textStyleCss(selector, {})).toBe('')
  })
})
