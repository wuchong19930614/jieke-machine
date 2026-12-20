'use client'

import { toast } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

type Props = {
  cellData?: boolean | null
  rowData: { id: number; title?: string; _status?: string; updatedAt?: string }
}

export function CaseHomeCell(props: Props) {
  const { id, updatedAt, _status } = props.rowData
  return <Toggle key={[id, updatedAt, _status, props.cellData].join(':')} {...props} />
}

function Toggle({ cellData, rowData: { id, title, _status } }: Props) {
  const router = useRouter()
  const [checked, setChecked] = useState(Boolean(cellData))
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const draft = _status === 'draft'
  const available = draft || _status === 'published'

  async function save(next: boolean) {
    if (busy.current || !available) return
    busy.current = true
    setSaving(true)
    try {
      const response = await fetch(`/api/cms/cases/${id}?depth=0&draft=${draft}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-jk-case-home': `${_status}:${Number(checked)}`,
        },
        body: JSON.stringify({ showOnHome: next }),
      })
      if (!response.ok) {
        toast.error(response.status === 403 ? '没有权限修改此案例。'
          : response.status === 409 ? '案例状态已变更，请刷新后重试。' : '保存失败，请刷新后重试。')
        return
      }
      const { doc } = await response.json()
      if (doc?.id !== id || doc._status !== _status || doc.showOnHome !== next) {
        throw new Error('Unexpected case update response')
      }
      setChecked(next)
      toast.success(draft ? '已保存到草稿，发布后生效。' : '已更新首页展示设置。')
    } catch {
      toast.error('无法确认保存结果，请刷新核对。')
    } finally {
      busy.current = false
      setSaving(false)
      router.refresh()
    }
  }

  return (
    <label
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      title={draft ? '草稿发布后生效' : '展示到首页'}
      style={{ display: 'inline-flex', padding: 5 }}
    >
      <input
        type="checkbox"
        aria-label={`${title || id} 展示到首页`}
        checked={checked}
        disabled={!available || saving}
        onChange={(event) => void save(event.target.checked)}
        style={{ width: 18, height: 18, cursor: saving ? 'wait' : 'pointer' }}
      />
    </label>
  )
}
