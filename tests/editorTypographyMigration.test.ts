import { describe, expect, it } from 'vitest'
import { Products } from '@/collections/Products'
import { Cases } from '@/collections/Cases'
import { HomePage } from '@/globals/HomePage'
import { readStoredStyle, storedTypographyPaths, typographyStorage, writeStoredStyle } from '@/lib/editorTypographyStorage'
import { collectTextStyles } from '@/lib/textStyle'
import { migrations } from '@/migrations'
import type { Field } from 'payload'

function flatten(fields: Field[], prefix = '', result = new Map<string, Field>()) {
  for (const field of fields) {
    const path = 'name' in field && field.name ? prefix + field.name : prefix.slice(0, -1)
    if ('name' in field && field.name) result.set(path, field)
    if ('fields' in field && Array.isArray(field.fields)) flatten(field.fields, 'name' in field && field.name ? path + '.' : prefix, result)
  }
  return result
}

describe('typography without database schema changes', () => {
  it('uses only UI fields for the new controls and existing JSON fields for storage', () => {
    expect(flatten(Products.fields).get('specTable')?.type).toBe('json')
    expect(migrations.some(migration => migration.name.endsWith('_editor_typography'))).toBe(false)
    for (const [scope, config] of [['home-page', HomePage], ['products', Products], ['cases', Cases]] as const) {
      const fields = flatten(config.fields)
      for (const path of storedTypographyPaths[scope]) {
        const stylePath = path + 'Style'
        expect(fields.get(stylePath)?.type, scope + ':' + path).toBe('ui')
        const storage = typographyStorage(scope, stylePath)!
        expect(fields.get(storage.path)?.type, storage.path).toBe('json')
      }
    }
  })

  it('keeps the original style and independent controls through edits and resets', () => {
    const country = typographyStorage('cases', 'countryStyle')
    const delivery = typographyStorage('cases', 'deliveryDateStyle')
    let carrier = writeStoredStyle({ size: 32 }, { color: '#123456' }, country)
    carrier = writeStoredStyle(carrier, { size: 18 }, delivery)
    carrier = writeStoredStyle(carrier, { size: 40 }, null)
    expect(readStoredStyle(carrier, country)).toEqual({ color: '#123456' })
    expect(readStoredStyle(carrier, delivery)).toEqual({ size: 18 })
    expect(collectTextStyles({ titleStyle: carrier })).toEqual({
      title: { size: 40 }, country: { color: '#123456' }, deliveryDate: { size: 18 },
    })
    carrier = writeStoredStyle(carrier, null, null)
    carrier = writeStoredStyle(carrier, null, country)
    expect(collectTextStyles({ titleStyle: carrier })).toEqual({ deliveryDate: { size: 18 } })
  })

  it('keeps banner styles attached to the row after reordering and resolves other homepage paths', () => {
    const description = typographyStorage('home-page', 'banners.slides.0.descriptionStyle')
    const guide = typographyStorage('home-page', 'guides.titleStyle')
    const banner = { titleStyle: writeStoredStyle({ size: 42 }, { size: 20 }, description) }
    const home = { aboutIntro: { titleStyle: writeStoredStyle(null, { size: 30 }, guide) }, banners: { slides: [{}, banner] } }
    expect(collectTextStyles(home)).toEqual({
      'guides.title': { size: 30 }, 'banners.slides.1.title': { size: 42 }, 'banners.slides.1.description': { size: 20 },
    })
  })
})
