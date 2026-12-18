'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { descriptiveAlt } from '@/content/imageAlt'

export function MediaResolutionNotice() {
  const { data } = useDocumentInfo()
  const alt = useFormFields(([fields]) => fields.alt?.value)
  const usage = useFormFields(([fields]) => fields.usage?.value)
  const file = useFormFields(([fields]) => fields.file?.value)
  const mime = file && typeof file === 'object' && 'type' in file ? file.type : data?.mimeType
  const invalid = typeof mime === 'string' && mime.startsWith('image/') && usage !== 'decorative'
    && typeof alt === 'string' && alt.trim() !== '' && !descriptiveAlt(alt)
  const filename = data?.filename
  const width = data?.width
  const thumbnail = typeof filename === 'string' && filename.match(/-400x\d+(?:-[^.]*)?\.[^.]+$/i)
  return <>
    {invalid && <p role="alert" className="jk-media-resolution-notice">
      替代文字需要用英文描述图片内容，不能只填数字、文件名或网址。
    </p>}
    {thumbnail && typeof width === 'number' && width > 400 && <p className="jk-media-resolution-notice" role="status">
      此媒体记录标注宽度为 {width} px，但文件名指向 400 px 缩略图。请在本条记录中替换为高清原图，已引用这条记录的页面会随之更新。
    </p>}
  </>
}
