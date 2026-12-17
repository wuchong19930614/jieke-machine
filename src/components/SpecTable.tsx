// 参数表（技术方案 3.4、4.4）：多型号对比，只显示公开的行；手机上可横向滑动，参数名列固定
import type { LocateAttrs } from '@/lib/locator'
import { normalizeSpecTable, publicRows } from '@/lib/specTable'

type Part = 'specsModel' | 'specsSwipe' | 'specsEmpty'
type Props = {
  value: unknown
  texts: Record<Part, string>
  caption: string
  attrs?: Partial<Record<Part | 'cells', LocateAttrs>>
}

export function SpecTable({ value, texts, caption, attrs }: Props) {
  const table = normalizeSpecTable(value)
  const rows = publicRows(table)
  if (!rows.length || !table.models.length) return null
  return (
    <>
      {table.models.length > 1 ? <p className="lp-specs-hint" {...attrs?.specsSwipe}>{texts.specsSwipe}</p> : null}
      <div className="lp-specs-wrap">
        <table className="lp-specs">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" {...attrs?.cells} {...attrs?.specsModel}>{texts.specsModel}</th>
              {table.models.map((model) => (
                <th key={model.id} scope="col" {...attrs?.cells}>
                  {model.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" {...attrs?.cells}>{row.label}</th>
                {table.models.map((model) => (
                  <td key={model.id} {...attrs?.cells} {...(!row.values[model.id] ? attrs?.specsEmpty : undefined)}>{row.values[model.id] || texts.specsEmpty}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
