import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { ProductChatButton } from '@/components/client/ProductChatButton'
import { WhatsAppLink } from '@/components/client/WhatsAppLink'

const open = vi.hoisted(() => vi.fn())
vi.mock('@/components/client/UiProvider', () => ({
  useUi: () => ({ open, productName: 'Garlic & Onion' }),
}))
vi.mock('@/lib/client/analytics', () => ({ track: vi.fn() }))

it('opens the existing service dialog and passes the button for focus restoration', () => {
  const button = ProductChatButton({ label: 'Start Chat' })
  expect(renderToStaticMarkup(button)).toContain('Start Chat')
  expect(button.props.type).toBe('button')
  const trigger = {}
  button.props.onClick({ currentTarget: trigger })
  expect(open).toHaveBeenCalledExactlyOnceWith('chat', trigger)
})

it('prepares a WhatsApp conversation about the current product', () => {
  const html = renderToStaticMarkup(createElement(WhatsAppLink, {
    number: '+1 555 0100', message: 'Hi', productMessage: 'About {productName}',
  }, 'WhatsApp'))
  expect(html).toContain('https://wa.me/15550100?text=About%20Garlic%20%26%20Onion')
  expect(html).toContain('target="_blank"')
})
