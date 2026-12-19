import { HOME_PRODUCT_COPY } from '@/content/homepage'

export const coreLines = [...HOME_PRODUCT_COPY].filter(([, item]) => item.image !== 'cutter')
export type LineCard = { title?: string; button?: string; imageId?: number }

// Preview paths only. The shared button field can still locate its first child.
export function lineCardPath(slug: string, field: 'title' | 'button') {
  return field === 'button' ? `productLines.buttonText.${slug}` : `productLines.lineCardEditor.${slug}.title`
}

export function lineCards(value: unknown): Record<string, LineCard> {
  const raw = (value as { lineCards?: Record<string, LineCard> } | null)?.lineCards
  const cards: Record<string, LineCard> = {}
  for (const [slug] of coreLines) {
    const card = raw?.[slug]
    if (!card) continue
    cards[slug] = {
      title: typeof card.title === 'string' ? card.title : undefined,
      button: typeof card.button === 'string' ? card.button : undefined,
      imageId: typeof card.imageId === 'number' && Number.isSafeInteger(card.imageId) && card.imageId > 0 ? card.imageId : undefined,
    }
  }
  return cards
}
