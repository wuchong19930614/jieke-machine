import { z } from 'zod'
import { MACHINE_SECTIONS } from './constants'
import { youtubeId } from './youtube'

export const modules = [
  ...MACHINE_SECTIONS.map((m) => ({ key: String(m.value), title: m.label.replace(/^\d+ /, '') })),
]
modules.splice(3, 0, { key: 'materials', title: '适用物料' })
modules.splice(6, 0, { key: 'equipment', title: '设备配置' })

const text = z.string().trim().max(500)
const key = text.regex(/^[a-z0-9-]{1,100}$/)
const ref = z.number().int().positive().nullable()
const content = z.object({ name: text.min(1), image: ref, description: z.string().trim().max(3000) })
const category = content.extend({
  id: key,
  parent: key.nullable(),
  enabled: z.boolean(),
  slug: text.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  seoTitle: text,
  seoDescription: text,
})
const item = content.extend({ visible: z.boolean() })
export const extension = z.object({
  category: key.nullable(),
  materials: z.array(content),
  steps: z.array(content.extend({ branches: z.array(content) })),
  equipment: z.array(item.extend({ model: text, machine: ref })),
  videos: z.array(
    z.object({ name: text.min(1), image: ref, visible: z.boolean(), url: text.refine((v) => !!youtubeId(v)) }),
  ),
  layout: z.array(z.object({ key: text, visible: z.boolean() })).nullable(),
})
export type Line = z.infer<typeof extension>
export type Category = z.infer<typeof category>
export const blankLine = (): Line => ({
  category: null,
  materials: [],
  steps: [],
  equipment: [],
  videos: [],
  layout: null,
})
export const catalogSchema = z
  .object({
    categories: z.array(category).max(1000),
    lines: z.record(z.string().regex(/^[1-9]\d*$/), extension),
  })
  .superRefine(({ categories, lines }, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
    const byId = new Map(categories.map((c) => [c.id, c]))
    if (byId.size !== categories.length || new Set(categories.map((c) => c.slug)).size !== categories.length)
      fail('分类或网址重复')
    for (const c of categories) {
      const seen = new Set([c.id])
      let p = c.parent
      while (p) {
        if (seen.has(p) || !byId.has(p)) {
          fail('父分类不存在或形成循环')
          break
        }
        seen.add(p)
        p = byId.get(p)!.parent
      }
    }
    for (const line of Object.values(lines)) {
      if (line.category && !byId.has(line.category)) fail('分类仍有关联产品')
      if (line.layout) {
        const keys = line.layout.map((row) => row.key)
        const required = modules.filter((m) => m.key !== 'applications')
        if (
          new Set(keys).size !== keys.length ||
          keys.some((k) => !modules.some((m) => m.key === k)) ||
          required.some((m) => !keys.includes(m.key))
        )
          fail('模块顺序无效')
      }
    }
  })
export type Catalog = z.infer<typeof catalogSchema>
export function activeCategories(categories: Category[], parent: string | null = null): Category[] {
  return categories
    .filter((c) => c.enabled && c.parent === parent)
    .flatMap((c) => [c, ...activeCategories(categories, c.id)])
}
export function imageIds(line: Line) {
  return [
    ...line.materials,
    ...line.steps.flatMap((s) => [s, ...s.branches]),
    ...line.equipment,
    ...line.videos,
  ].map((x) => x.image)
}
export function layoutFor(rows?: { module?: string | null; visible?: boolean | null }[] | null) {
  const result = (rows ?? [])
    .filter((r) => modules.some((m) => m.key === r.module))
    .map((r) => ({ key: r.module!, visible: r.visible !== false }))
  for (const m of modules) {
    if (result.some((r) => r.key === m.key)) continue
    const after = m.key === 'materials' ? 'introduction' : m.key === 'equipment' ? 'process' : ''
    const i = result.findIndex((r) => r.key === after)
    result.splice(i < 0 ? result.length : i + 1, 0, { key: m.key, visible: !rows?.length || !!after })
  }
  return result
}

export function lineLayout(rows: NonNullable<Line['layout']>) {
  return rows.filter((row) => row.key !== 'applications')
}

export function catalogLinks(categories: Category[]) {
  const depths = new Map<string, number>()
  return categories.map((c) => {
    const depth = c.parent ? (depths.get(c.parent) ?? 0) + 1 : 0
    depths.set(c.id, depth)
    return { href: '/production-lines/' + c.slug + '/', label: c.name, depth }
  })
}
