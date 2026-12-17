'use client'

import { useSyncExternalStore, type ComponentPropsWithoutRef } from 'react'

const query = '(max-width: 767px)'
function subscribe(notify: () => void) {
  const screen = window.matchMedia(query)
  screen.addEventListener('change', notify)
  return () => screen.removeEventListener('change', notify)
}

// <picture> has only one alt attribute. Follow the same media query as its <source>.
export function PictureImage({ alt, mobileAlt, ...props }: ComponentPropsWithoutRef<'img'> & { mobileAlt?: string }) {
  const mobile = useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={mobile ? mobileAlt ?? alt : alt} />
}
