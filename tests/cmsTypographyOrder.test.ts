import type { Field } from 'payload'
import { describe, expect, it } from 'vitest'

import { Cases } from '@/collections/Cases'
import { Products } from '@/collections/Products'
import { AboutPage } from '@/globals/AboutPage'
import { HomePage } from '@/globals/HomePage'
import { CasesPage, ContactPage, ProductsPage } from '@/globals/ListPages'
import { typographyStorage } from '@/lib/editorTypographyStorage'
import { labelForPath } from '@/lib/fieldWalk'

function shown(fields: Field[]): Field[] {
  return fields.flatMap(field => {
    if (field.admin && 'hidden' in field.admin && field.admin.hidden) return []
    if (field.type === 'collapsible' || field.type === 'row') return shown(field.fields)
    return [field]
  })
}

const fieldName = (field?: Field) => (field && 'name' in field ? field.name : '')

function children(fields: Field[], path: string): Field[] {
  return path.split('.').reduce((container, key) => {
    const field = shown(container).find(field => fieldName(field) === key)
    if (field?.type !== 'group' && field?.type !== 'array') throw new Error('Editor field missing: ' + path)
    return field.fields
  }, fields)
}

function expectOrder(fields: Field[], names: string[]) {
  const actual = shown(fields).map(fieldName)
  const positions = names.map(name => {
    const index = actual.indexOf(name)
    expect(index, 'missing editor field ' + name).toBeGreaterThanOrEqual(0)
    return index
  })
  expect(positions, names.join(' → ')).toEqual([...positions].sort((a, b) => a - b))
}

function expectStyle(fields: Field[], path: string) {
  const lastDot = path.lastIndexOf('.')
  const name = path.slice(lastDot + 1)
  const peers = lastDot === -1 ? fields : children(fields, path.slice(0, lastDot))
  const flattened = shown(peers)
  const field = flattened.find(field => fieldName(field) === name + 'Style')
  const scope = fields === HomePage.fields ? 'home-page' : fields === Products.fields ? 'products' : fields === Cases.fields ? 'cases' : undefined
  expect(field?.type, path + ' editor style sibling').toBe(typographyStorage(scope, path + 'Style') ? 'ui' : 'json')
  expectOrder(peers, [name, name + 'Style'])
}

describe('CMS order and typography contract', () => {
  it('edits the current fixed homepage modules in their public order', () => {
    expectOrder(HomePage.fields, [
      'showTopBar', 'banners', 'productLines', 'companyStats', 'aboutIntro', 'factory',
      'featuredCases', 'standalone', 'guides', 'inquiry',
    ])
    expectOrder(children(HomePage.fields, 'aboutIntro'), ['title', 'titleStyle', 'summary', 'summaryStyle', 'buttonText', 'buttonTextStyle'])
    expectOrder(children(HomePage.fields, 'inquiry'), ['title', 'titleStyle', 'text', 'textStyle', 'buttonText', 'buttonTextStyle', 'whatsappText', 'whatsappTextStyle'])
  })

  it.each(['banners.slides', 'productLines', 'aboutIntro', 'featuredCases', 'standalone', 'guides', 'inquiry'])(
    'puts the main heading first in the homepage %s editor',
    path => expect(fieldName(shown(children(HomePage.fields, path))[0])).toBe('title'),
  )

  it.each([
    'banners.slides.description', 'aboutIntro.summary',
    'standalone.title', 'standalone.subtitle', 'guides.title', 'guides.subtitle',
    'guides.buttonText', 'inquiry.whatsappText',
  ])('keeps editable homepage text %s tied to its style input', path => expectStyle(HomePage.fields, path))

  it.each(['title', 'summary', 'process', 'application'])(
    'keeps homepage product card %s at its existing path, with its own style input',
    name => expectStyle(Products.fields, 'homeCard.' + name),
  )

  it.each(['banner', 'intro', 'scenes', 'capabilities'])(
    'puts the main heading first in the About Us %s editor',
    path => expect(fieldName(shown(children(AboutPage.fields, path))[0])).toBe('title'),
  )

  it('pairs every project overview label with its original value and style in display order', () => {
    const panel = Cases.fields.find(field => field.type === 'collapsible' && field.label === '项目概况')
    if (panel?.type !== 'collapsible') throw Error('Missing overview')
    expect(fieldName(panel.fields[0])).toBe('overview_overviewTitleTitles')
    expect(panel.fields.filter(field => field.type === 'row').map(row => row.fields.map(fieldName))).toEqual([
      ['overview_customerTitles', 'customerName', 'customerNameStyle'],
      ['overview_countryTitles', 'country', 'countryStyle'],
      ['overview_configurationTitles', 'equipmentConfiguration', 'equipmentConfigurationStyle'],
      ['overview_capacityTitles', 'capacity', 'capacityStyle'],
      ['overview_deliveryDateTitles', 'deliveryDate', 'deliveryDateStyle'],
    ])
  })

  it('uses one editable case image and retains old hero-only records', async () => {
    const names = shown(Cases.fields).map(fieldName)
    expect(names).not.toContain('heroImage')
    expect(names.indexOf('coverImage')).toBeGreaterThan(-1)
    expect(names.indexOf('coverCaption')).toBeGreaterThan(names.indexOf('coverImage'))
    const read = Cases.hooks!.afterRead![0]
    const legacy = { heroImage: 7, heroImageFit: 'contain', heroImageRatio: '4/3' }
    expect(await read({ doc: legacy } as Parameters<typeof read>[0])).toMatchObject({
      coverImage: 7, coverImageFit: 'contain', coverImageRatio: '4/3',
    })
    const doc = { ...legacy, coverImage: 8, coverCaption: 'Factory' }
    expect(await read({ doc } as Parameters<typeof read>[0])).toEqual(doc)
    const change = Cases.hooks!.beforeChange![0]
    const clear = await change({ data: { coverImage: null }, originalDoc: doc, req: { headers: new Headers() } } as unknown as Parameters<typeof change>[0])
    expect(clear).toMatchObject({ coverImage: null, heroImage: null })
  })

  it('keeps only five case content panels and SEO settings without dropping legacy content fields', () => {
    const panels = Cases.fields.filter(field => field.type === 'collapsible')
    expect(panels.filter(panel => !panel.admin?.hidden).map(panel => panel.label)).toEqual([
      '页头与主图', '项目概况', '现场图片', '案例视频', '仅首页展示设置', '搜索引擎与分享设置（不在页面上显示）',
    ])
    const stored = panels.filter(panel => panel.admin?.hidden).flatMap(panel => panel.fields.map(fieldName))
    expect(stored).toEqual(expect.arrayContaining(['customerRequirements', 'solution', 'deliveryOperation', 'products']))
  })

  it('keeps public page titles first, with style settings', () => {
    for (const fields of [ProductsPage.fields, CasesPage.fields, ContactPage.fields, Cases.fields]) {
      expect(fieldName(shown(fields).find(field => field.type !== 'ui'))).toBe('title')
      expectStyle(fields, 'title')
    }
  })

  it.each([
    ['companyStats.stats', HomePage.fields, 'source', 'text'],
    ['factory', HomePage.fields, 'replacementNote', 'textarea'],
    ['homeCard.asset', Products.fields, 'replacementNote', 'textarea'],
  ] as const)('keeps an internal metadata field stored without an editor for %s', (container, fields, name, type) => {
    const peers = children(fields, container)
    const field = peers.find(field => fieldName(field) === name)
    expect(field?.type, container + '.' + name).toBe(type)
    expect(field?.admin).toMatchObject({ hidden: true })
    expect(shown(peers).map(fieldName)).not.toContain(name)
    expect(labelForPath(fields, container + '.' + name)).toBeTruthy()
  })

  it('preserves paths for legacy arrays and preview field location', () => {
    expect(labelForPath(HomePage.fields, 'banners.slides.2.title')).toBeTruthy()
    expect(labelForPath(HomePage.fields, 'companyStats.stats.1.value')).toBeTruthy()
    expect(labelForPath(Products.fields, 'sectionTexts.introTitle')).toBeTruthy()
    expect(labelForPath(Products.fields, 'processSteps.2.description')).toBeTruthy()
    expect(labelForPath(Cases.fields, 'sectionTexts.requirements')).toBeTruthy()
    expect(labelForPath(Cases.fields, 'photos.1.caption')).toBeTruthy()
  })

  it('keeps the product video title above its URL and its style under the title', () => {
    const video = Products.fields.find(field => field.admin && 'className' in field.admin &&
      field.admin.className === 'jk-product-module-video')
    expect(video?.type).toBe('collapsible')
    if (video?.type !== 'collapsible') throw new Error('Missing video editor')
    expect(fieldName(shown(video.fields)[0])).toBe('videoTitle')
    expectOrder(video.fields, ['videoTitle', 'videoTitleStyle', 'videoUrl'])
  })
})

it('keeps the native product editor and list-level category management', () => {
  const names = Products.fields.map(fieldName)
  expect(names).toEqual(expect.arrayContaining(['productEditorOrder', 'sections']))
  expect(names).not.toContain('lineSettings')
  expect(Products.admin?.components?.beforeList).toContain('@/admin/views/LinesEditor#LineCategories')
})

it('hides only the empty-list button controls while keeping the stored fields', () => {
  const fields = children(ProductsPage.fields, 'listTexts')
  const visible = shown(fields).map(fieldName)
  expect(visible).toContain('emptyText')
  for (const name of ['emptyButton', 'emptyButtonStyle']) {
    expect(fields.map(fieldName)).toContain(name)
    expect(visible).not.toContain(name)
  }
})
