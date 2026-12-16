// @vitest-environment happy-dom
import { expect, test } from 'vitest'
import { track, confirmedLead } from '@/lib/client/analytics'
import { setAnalyticsAllowed } from '@/lib/client/consent'

test('only an eligible new saved inquiry counts, not traps, retries or failures', () => {
  const saved = { ok: true, leadEligible: true, inquiryRef: 'test' }
  expect(confirmedLead(201, saved)).toBe(true)
  expect(confirmedLead(500, saved)).toBe(false)
  expect(confirmedLead(201, { ...saved, ok: false })).toBe(false)
  expect(confirmedLead(201, { ...saved, leadEligible: false })).toBe(false)
  expect(confirmedLead(201, { ok: true, inquiryRef: 'test' })).toBe(false)
  expect(confirmedLead(201, { ok: true, inquiryRef: '' })).toBe(false)
})

test('allowlisted product context, no user input or events after opt out', () => {
  window.dataLayer = []
  history.replaceState(null, '', '/contact/?product=123&email=private')
  track('generate_lead', { form_source: 'contact_page' })
  expect(window.dataLayer).toEqual([{event:'generate_lead', product_id:'P003', form_source:'contact_page'}])
  history.replaceState(null, '', '/contact/?product=private')
  track('product_inquiry_click')
  expect(window.dataLayer[1]).toMatchObject({ product_id:'unassigned' })
  setAnalyticsAllowed(false)
  track('generate_lead')
  expect(window.dataLayer).toHaveLength(2)
  setAnalyticsAllowed(true)
})
