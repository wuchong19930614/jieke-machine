'use client'

import { useField, useForm, useFormFields } from '@payloadcms/ui'
import { companionFor, companionLabel } from '@/lib/productCompanion'
import { TextStyleEditor } from './TextStyleField'

export function ProductCompanion() {
  const slug = useFormFields(([fields]) => fields.slug?.value)
  const target = companionFor(String(slug))
  const { getField } = useForm()
  const { value, setValue } = useField<Record<string, unknown>>({ path: 'nameStyle' })
  if (!target) return null

  return <div className="field-type text" id="field-companionLabel">
    <label htmlFor="companion-label">关联产品链接文字</label>
    <input id="companion-label" type="text" value={companionLabel(value, target.label)}
      onChange={event => setValue({
        ...(getField('nameStyle')?.value as Record<string, unknown>),
        companionLabel: event.target.value,
      })} />
    <p>显示在简介下方，清空后隐藏。关联产品未发布或已在关联产品模块展示时不重复显示。</p>
    <TextStyleEditor path="companionLabelStyle" target="关联产品链接文字" />
  </div>
}
