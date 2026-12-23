import type { Field } from 'payload'
import type { CaseGallery } from './caseGallery'
import type { TextStyle } from './textStyle'

export type TypographyScope = 'home-page' | 'products' | 'cases'

const fields: Record<TypographyScope, readonly string[]> = {
  'home-page': [
    'banners.slides.description', 'aboutIntro.summary', 'standalone.title', 'standalone.subtitle',
    'guides.title', 'guides.subtitle', 'guides.buttonText', 'inquiry.whatsappText',
  ],
  products: [
    'homeCard.title', 'homeCard.summary', 'homeCard.process', 'homeCard.application',
    'introduction', 'features', 'processText', 'audience', 'projectSupport', 'specTable',
    'sectionTexts.specsModel', 'sectionTexts.specsSwipe', 'sectionTexts.specsEmpty', 'sectionTexts.brochureMeta',
  ],
  cases: [
    'country', 'deliveryDate', 'customerRequirements', 'solution', 'deliveryOperation',
    'sectionTexts.customer', 'sectionTexts.country', 'sectionTexts.configuration',
    'sectionTexts.capacity', 'sectionTexts.deliveryDate',
  ],
}

export const storedTypographyPaths = fields

export function typographyStorage(scope: string | undefined, path: string) {
  if (scope === 'products' && path === 'companionLabelStyle') return { path: 'nameStyle', key: 'companionLabel', relative: false }
  if (scope === 'cases' && path === 'photoDescriptionStyle') return { path: 'sectionTexts.photosStyle', key: 'photoDescription', relative: false }
  if (!path.endsWith('Style')) return null
  const key = path.replace(/Style$/, '')
  const normalized = key.replace(/\.\d+(?=\.)/g, '')
  if (!scope || !(scope in fields) || !fields[scope as TypographyScope].includes(normalized)) return null
  if (scope === 'home-page' && normalized === 'banners.slides.description') {
    return { path: path.replace(/descriptionStyle$/, 'titleStyle'), key: 'description', relative: true }
  }
  return { path: scope === 'home-page' ? 'aboutIntro.titleStyle' : scope === 'products' ? 'nameStyle' : 'titleStyle', key, relative: false }
}

type StyleMap = Record<string, TextStyle | null>
type StoredStyle = TextStyle & { listGroups?: Record<string,unknown>; listHidden?: boolean; caseOrder?: string[]; gallery?: CaseGallery; companionLabel?: string; extraStyles?: StyleMap; lineCards?: Record<string, unknown>; rowStyles?: StyleMap }

export function readStoredStyle(value: unknown, storage: ReturnType<typeof typographyStorage>): TextStyle | null {
  const record = (value ?? {}) as StoredStyle
  if (storage) return (storage.relative ? record.rowStyles : record.extraStyles)?.[storage.key] ?? null
  const { listGroups: _groups, listHidden: _hidden, caseOrder: _order, gallery: _gallery, extraStyles: _extra, rowStyles: _row, lineCards: _cards, companionLabel: _label, ...style } = record
  return Object.keys(style).length ? style : null
}

export function writeStoredStyle(value: unknown, style: TextStyle | null, storage: ReturnType<typeof typographyStorage>): StoredStyle | null {
  const record = (value ?? {}) as StoredStyle
  if (storage) {
    const map = storage.relative ? 'rowStyles' : 'extraStyles'
    const next = { ...record, [map]: { ...record[map] } }
    if (style) next[map]![storage.key] = style
    else delete next[map]![storage.key]
    if (!Object.keys(next[map]!).length) delete next[map]
    return Object.keys(next).length ? next : null
  }
  const next = { ...style, ...(record.listGroups && { listGroups:record.listGroups }), ...(record.listHidden && { listHidden:true }), ...(record.caseOrder && { caseOrder: record.caseOrder }), ...(record.gallery && { gallery: record.gallery }), ...(typeof record.companionLabel === 'string' && { companionLabel: record.companionLabel }), ...(record.lineCards && { lineCards: record.lineCards }), ...(record.extraStyles && { extraStyles: record.extraStyles }), ...(record.rowStyles && { rowStyles: record.rowStyles }) }
  return Object.keys(next).length ? next : null
}

// These controls have a form path and a renderer only. Payload must not create a SQL column for them.
export function reuseTypographyFields(scope: TypographyScope, source: Field[], prefix = ''): Field[] {
  return source.map(field => {
    const path = 'name' in field && field.name ? prefix + field.name : prefix.slice(0, -1)
    if (field.type === 'json' && typographyStorage(scope, path)) {
      return { name: field.name, type: 'ui', label: field.label, admin: field.admin } as Field
    }
    if ('fields' in field && Array.isArray(field.fields)) {
      return { ...field, fields: reuseTypographyFields(scope, field.fields, 'name' in field && field.name ? path + '.' : prefix) } as Field
    }
    return field
  })
}
