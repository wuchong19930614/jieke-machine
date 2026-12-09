'use client'

import { useDocumentInfo, useFormModified } from '@payloadcms/ui'
import { useEffect, useRef, useState } from 'react'

const labels = { submit: '提交审核', approve: '批准', reject: '驳回', publish: '发布已批准版本', withdraw: '下架公开版本' }
const statuses: Record<string, string> = {
  draft: '草稿', 'pending-review': '待审核', approved: '已批准', rejected: '已驳回', published: '已发布', withdrawn: '已下架',
}
type Action = keyof typeof labels
type State = { versionId: number; status: string; actions: Action[]; comments?: string }

export function BlogEditorialField() {
  const { id, lastUpdateTime } = useDocumentInfo()
  const modified = useFormModified()
  const [state, setState] = useState<State>()
  const [comments, setComments] = useState('')
  const [topicConfirmed, setTopicConfirmed] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [refresh, setRefresh] = useState(0)
  const previous = useRef<{ fingerprint: string; key: string } | null>(null)

  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    setState(undefined)
    fetch('/api/blog/editorial?postId=' + id, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status))
        setState(await res.json())
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage('无法读取当前审核状态。')
      })
    return () => controller.abort()
  }, [id, lastUpdateTime, refresh])

  async function send(action: Action) {
    if (!state || modified || pending) return
    const body = { action, postId: Number(id), versionId: state.versionId, comments, topicConfirmed }
    const fingerprint = JSON.stringify(body)
    if (previous.current?.fingerprint !== fingerprint) {
      previous.current = { fingerprint, key: crypto.randomUUID() }
    }
    setPending(true)
    setMessage('')
    try {
      const response = await fetch('/api/blog/editorial', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, key: previous.current.key }),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(response.status === 503 ? '提交结果暂未确认。请保留当前内容，点击同一按钮重试。' : String(result.code))
        if (response.status === 409) setRefresh((value) => value + 1)
        return
      }
      previous.current = null
      setComments('')
      setTopicConfirmed(false)
      setMessage(statuses[result.status])
      setRefresh((value) => value + 1)
    } catch {
      setMessage('请求连接中断。请保留当前内容，点击同一按钮核对结果。')
    } finally {
      setPending(false)
    }
  }

  return <fieldset disabled={pending || modified} style={{ marginBottom: '1.5rem' }}>
    <legend>文章版本审核</legend>
    {!id && <p>保存草稿后即可提交审核。</p>}
    {modified && <p>请先保存草稿。</p>}
    {state && <p>版本 {state.versionId} · {statuses[state.status]} {state.comments}</p>}
    {(state?.actions.includes('reject') || state?.actions.includes('withdraw')) && <label>审核意见或下架原因
      <textarea maxLength={2000} value={comments} onChange={(event) => setComments(event.target.value)} />
    </label>}
    {state?.actions.includes('approve') && <label>
      <input type="checkbox" checked={topicConfirmed} onChange={(event) => setTopicConfirmed(event.target.checked)} /> 已人工确认选题
    </label>}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem' }}>
      {state?.actions.map((action) => <button key={action} type="button" disabled={(action === 'reject' || action === 'withdraw') && !comments.trim()}
        onClick={() => void send(action)}>{labels[action]}</button>)}
    </div>
    {message && <p role="status">{message}</p>}
  </fieldset>
}

export function HideGenericBlogPublication() { return null }
