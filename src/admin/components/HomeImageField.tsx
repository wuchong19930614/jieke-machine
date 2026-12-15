'use client'

import { UploadField, useFormFields } from '@payloadcms/ui'
import type { UploadFieldClientComponent } from 'payload'
import { useEffect, useRef } from 'react'

// Only a fresh selection switches the slot. Loading an old document, reordering
// slides or explicitly switching back to SAMPLE must keep the saved choice.
export const HomeImageField: UploadFieldClientComponent = (props) => {
  const { path, readOnly } = props
  const field = useFormFields(([fields]) => fields[path])
  const dispatch = useFormFields(([, dispatch]) => dispatch)
  const previous = useRef({ path, value: field?.value })
  useEffect(() => {
    const last = previous.current
    const value = field?.value
    previous.current = { path, value }
    if (readOnly || !value || last.path !== path || value === last.value || value === field.initialValue) return
    const parent = path.slice(0, path.lastIndexOf('.'))
    const banner = parent.startsWith('banners.slides.')
    dispatch({
      type: 'UPDATE',
      path: parent + (banner ? '.mediaApproved' : '.status'),
      value: banner ? true : 'approved',
    })
  }, [dispatch, field, path, readOnly])
  return <UploadField {...props} />
}
