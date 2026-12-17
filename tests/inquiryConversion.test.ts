import { expect, test, vi } from 'vitest'
import { POST } from '@/app/api/inquiries/route'
import { confirmedLead } from '@/lib/client/analytics'

const db = vi.hoisted(() => ({
  logger: { error: vi.fn() },
  count: async () => ({ totalDocs: 0 }),
  find: vi.fn().mockResolvedValue({ docs: [] }),
  create: vi.fn(),
}))
vi.mock('next/server', () => ({ after: vi.fn() }))
vi.mock('@/lib/payload', () => ({ getPayloadClient: async () => db }))
vi.mock('@/lib/server/formToken', () => ({ checkFormToken: () => ({ valid: true, ageMs: 30000 }), MIN_FILL_MS: 2000 }))
vi.mock('@/lib/server/inquiryMail', () => ({ deliverInquiryMails: async () => {} }))
vi.mock('@/lib/server/inquiryRef', () => ({ nextInquiryRef: async () => 'test', uniqueConflictField: () => null }))
vi.mock('@/lib/server/request', () => ({ clientIp: vi.fn(), hashIp: vi.fn(), readJson: (r: Request) => r.json() }))
vi.mock('@/lib/server/mail', () => ({}))
vi.mock('@/lib/server/retryMail', () => ({}))
vi.mock('@/lib/server/settings', () => ({ getSettingsUncached: async () => ({ form: { errServer: 'error' } }) }))
vi.mock('@/lib/server/turnstile', () => ({}))

async function submit(extra = {}) {
  const response = await POST(new Request('https://example.org/api/inquiries', {
    method: 'POST',
    body: JSON.stringify({ source:'contact_page', name:'Test', email:'test@example.org', country:'SA',
      requirements:'Need a line', submissionId:'fixture', ...extra }),
  }))
  return [response.status, confirmedLead(response.status, await response.json())]
}

test('route counts only the first clean insert, never a replay, honeypot, spam or failed write', async () => {
  db.create.mockImplementation(async ({ data }) => ({ ...data, id: 1 }))
  expect(await submit()).toEqual([201,true])
  db.find.mockResolvedValueOnce({ docs: [{ inquiryRef:'test', createdAt:new Date().toISOString() }] })
  expect(await submit()).toEqual([201,false])
  expect(await submit({website:'trap'})).toEqual([201,false])
  expect(db.create).toHaveBeenCalledTimes(1)
  expect(await submit({requirements:'https://example.org/ '.repeat(5)})).toEqual([201,false])
  db.create.mockRejectedValueOnce(new Error('fixture'))
  expect(await submit()).toEqual([500,false])
})
