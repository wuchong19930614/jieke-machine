'use client'

import { DraggableSortable, DraggableSortableItem, useField, useForm } from '@payloadcms/ui'
import { useEffect, useRef } from 'react'
import { caseOrder, casePanels } from '@/lib/caseOrder'

export function CaseOrder() {
  const { value, setValue } = useField<Record<string, unknown>>({ path: 'titleStyle' })
  const { getField } = useForm()
  const order = caseOrder(value)
  const root = useRef<HTMLDivElement>(null)
  // Reorder the existing editor panels without remounting their inputs.
  useEffect(() => {
    const fields = root.current?.closest<HTMLElement>('.render-fields')
    if (!fields) return
    fields.classList.add('jk-case-fields')
    order.forEach((id, index) => fields.style.setProperty('--case-' + id, String(index - order.length)))
    return () => {
      fields.classList.remove('jk-case-fields')
      order.forEach((id) => fields.style.removeProperty('--case-' + id))
    }
  }, [value])

  function move(from: number, to: number) {
    if (from === to || !order[from] || !order[to]) return
    const next = [...order]
    next.splice(to, 0, ...next.splice(from, 1))
    const current = getField('titleStyle')?.value as Record<string, unknown> | undefined
    setValue({ ...current, caseOrder: next })
  }

  return (
    <div className="jk-case-order" ref={root}>
      <strong>模块顺序</strong>
      <p>拖动或点击箭头调整本案例，发布后详情页同步。“仅首页展示设置”只调整后台位置。</p>
      <DraggableSortable ids={order} onDragEnd={({ moveFromIndex, moveToIndex }) => move(moveFromIndex, moveToIndex)}>
        {order.map((id, i) => (
          <DraggableSortableItem key={id} id={id}>
            {({ attributes, listeners, setNodeRef, transform, transition, isDragging }) => (
              <div ref={setNodeRef} style={{ transform, transition, zIndex: isDragging ? 1 : undefined }} className="jk-case-order__row">
                <button type="button" {...attributes} {...listeners} aria-label={'拖动' + casePanels[id]}>
                  ⠿　{casePanels[id]}
                </button>
                <button type="button" disabled={!i} onClick={() => move(i, i - 1)} aria-label={'上移' + casePanels[id]}>
                  ↑
                </button>
                <button type="button" disabled={i === order.length - 1} onClick={() => move(i, i + 1)} aria-label={'下移' + casePanels[id]}>
                  ↓
                </button>
              </div>
            )}
          </DraggableSortableItem>
        ))}
      </DraggableSortable>
    </div>
  )
}
