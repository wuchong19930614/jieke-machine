'use client'

import { useSyncExternalStore, type ReactNode } from 'react'

import type { LocateAttrs } from '@/lib/locator'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

const currentHash = () => window.location.hash.slice(1)
const serverHash = () => null

export function ProductCategoryNav({
  groups,
  label,
  empty,
}: {
  groups: { value: string; label: string; attrs?: LocateAttrs; content: ReactNode }[]
  label: string
  empty: ReactNode
}) {
  const hash = useSyncExternalStore(subscribe, currentHash, serverHash)
  const waitingForHash = hash === null
  const selected = groups.find(({ value }) => value === hash) ?? groups[0]

  return (
    <>
      <nav className="lp-catalog-categories" aria-label={label} data-pending-hash={waitingForHash || undefined}>
        {groups.map(({ value, label: name, attrs }) => (
          <a
            {...attrs}
            key={value}
            id={value}
            href={`#${value}`}
            aria-current={!waitingForHash && selected.value === value ? 'true' : undefined}
            aria-controls={`${value}-products`}
            onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              if (currentHash() === value) return
              // Update the fragment without scrolling the category row.
              window.history.pushState(null, '', `#${value}`)
              window.dispatchEvent(new HashChangeEvent('hashchange'))
            }}
          >
            {name}
          </a>
        ))}
      </nav>
      {groups.map(({ value, content }) => (
        <section
          key={value}
          id={`${value}-products`}
          aria-labelledby={value}
          className="lp-store-lines lp-catalog-panel"
          hidden={!waitingForHash && selected.value !== value}
        >
          {content ?? empty}
        </section>
      ))}
    </>
  )
}
