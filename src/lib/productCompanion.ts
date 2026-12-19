export function companionFor(slug: string) {
  if (slug === '3123') return { slug: 'tornado-cutting-machine', label: 'Explore the vegetable shredding step' }
  if (slug === 'tornado-cutting-machine') return { slug: '3123', label: 'See the complete produce preparation line' }
}

export function companionLabel(value: unknown, fallback: string) {
  const label = (value as { companionLabel?: unknown } | null)?.companionLabel
  return typeof label === 'string' ? label : fallback
}
