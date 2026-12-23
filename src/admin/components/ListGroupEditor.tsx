'use client'

import { useField, useForm } from '@payloadcms/ui'
import { useState } from 'react'
import { displaySettings, groupPath, otherKey, sizes, type GroupDisplay } from '@/lib/listGroups'
import { FileTextStyle } from './TextStyleField'

type Group = { key: string; title: string; description: string }
type Stored = { listGroups?: Record<string, GroupDisplay> }

export function ListGroupEditor({ groups }: { groups: Group[] }) {
  const [selected, select] = useState(groups[0].key)
  const { value, setValue } = useField<Stored>({ path: groupPath })
  const { getField } = useForm()
  const group = groups.find(g => g.key === selected) ?? groups[0]
  const config = displaySettings(value, group.key)
  function patch(changes: Partial<GroupDisplay>) {
    const current = getField(groupPath)?.value as Stored | undefined
    const prev = current?.listGroups
    setValue({ ...current, listGroups: { ...prev, [group.key]: { ...prev?.[group.key], ...changes } } })
  }
  const field = { width: '100%', padding: '9px', border: '1px solid var(--theme-elevation-150)', borderRadius: 5, background: 'var(--theme-input-bg)', color:'inherit' }
  return <div style={{ padding: 18, marginBottom: 22, border:'1px solid var(--theme-elevation-150)', borderRadius: 8 }}>
    <h3>展示分组</h3>
    {groups.length === 2 && <p>当前未读取到已发布大类，已有分组设置保留。</p>}
    <select aria-label="展示分组" style={field} value={group.key} onChange={e => select(e.target.value)}>
      {groups.map(g => <option key={g.key} value={g.key}>{g.key === otherKey ? '未分组生产线' : displaySettings(value,g.key).title?.trim() || g.title}</option>)}
    </select>
    <p>在产品管理中调整分类和产品归属。标题留空使用原名称，导航与分组共用完整标题。</p>
    <div key={group.key}>
      {(['title','description'] as const).map(key => {
        const label = key === 'title' ? '分组标题' : '分组说明'
        const Control = key === 'title' ? 'input' : 'textarea'
        const hidden = `${key}Hidden` as const
        const style = `${key}Style` as const
        return <div key={key} style={{marginBottom:14}}>
          <label style={{float:'right'}}><input type="checkbox" checked={!!config[hidden]} onChange={e=>patch({[hidden]:e.target.checked})} /> 隐藏{label}</label>
          <label>{label}<Control style={field} placeholder={group[key]} value={config[key] ?? group[key]} onChange={e=>patch({[key]:e.target.value})} /></label>
          <FileTextStyle target={label} path={'sections.'+group.key+'.'+key} value={config[style] ?? undefined} onChange={s=>patch({[style]:s})}/>
        </div>
      })}
      <label>电脑每行显示　<select style={{...field,width:106}} value={config.columns} onChange={e=>patch({columns:Number(e.target.value)})}>
        {sizes.map((size,i)=><option key={size} value={i+1}>{i+1} 张</option>)}
      </select></label>
      <p>建议上传 {sizes[(config.columns ?? 3)-1]} px，16:9 居中铺满。手机单列。</p>
    </div>
  </div>
}
