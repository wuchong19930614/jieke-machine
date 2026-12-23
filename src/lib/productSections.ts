import { LINE_SECTIONS, MACHINE_SECTIONS, PRODUCT_SECTION_DEFAULT_BACKGROUND } from './constants'

export function sectionOptions(category?: string | null) {
  return category === 'standalone-machine' ? MACHINE_SECTIONS : LINE_SECTIONS
}

type Row = { module?: string | null; visible?: boolean | null }

// Project legacy orders without touching the saved content of retired modules.
// Once converted, even a single remaining section is an intentional selection.
export function productSections<T extends Row>(rows: T[] | null | undefined, category?: string | null) {
  const options = sectionOptions(category)
  const kept = (rows ?? []).filter(row => options.some(o => o.value === row.module))
  if (kept.length && kept.length === rows?.length) return kept
  const defaults = options.map(({ value }) => ({
    module: value, visible: true, background: PRODUCT_SECTION_DEFAULT_BACKGROUND[value],
  }))
  if (!kept.length) return defaults
  if (category === 'standalone-machine') {
    return rows?.length === LINE_SECTIONS.length ? defaults.map(d => kept.find(r => r.module === d.module) ?? d) : kept
  }
  const full = rows?.length === MACHINE_SECTIONS.length && rows.every((r, i) => r.module === MACHINE_SECTIONS[i].value)
  if (full) return defaults.map(d => kept.find(r => r.module === d.module) ?? d)
  return kept.flatMap(row => {
    const extra = row.module === 'introduction' ? 'materials' : row.module === 'process' ? 'equipment' : null
    const card = defaults.find(d => d.module === extra)
    return card && !kept.some(r => r.module === extra) ? [row, card] : [row]
  })
}
