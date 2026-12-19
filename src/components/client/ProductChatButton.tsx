'use client'

import { Headset } from 'lucide-react'

import { track } from '@/lib/client/analytics'
import { useUi } from './UiProvider'

export function ProductChatButton({ label }: { label: string }) {
  const { open } = useUi()
  return (
    <button
      type="button"
      className="lp-outline"
      aria-haspopup="dialog"
      onClick={(event) => {
        track('open_chat', { entry: 'red' })
        open('chat', event.currentTarget)
      }}
    >
      <Headset size={16} aria-hidden="true" /> {label}
    </button>
  )
}
