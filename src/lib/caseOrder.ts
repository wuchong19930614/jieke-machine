export const casePanels = {
  heading: '页头与主图',
  overview: '项目概况',
  photos: '现场图片',
  video: '案例视频',
  equipment: '使用的生产线',
  actions: '底部按钮',
  home: '仅首页展示设置',
} as const

export type CasePanel = keyof typeof casePanels
const defaults = Object.keys(casePanels) as CasePanel[]

export function caseOrder(value: unknown): CasePanel[] {
  const saved = (value as { caseOrder?: unknown } | null)?.caseOrder
  const valid = Array.isArray(saved) ? saved.filter((id): id is CasePanel => defaults.includes(id)) : []
  return [...new Set([...valid, ...defaults])]
}
