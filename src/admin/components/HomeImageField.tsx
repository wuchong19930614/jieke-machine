'use client'

import { UploadField, useFormFields } from '@payloadcms/ui'
import type { UploadFieldClientComponent } from 'payload'
import { useEffect, useRef } from 'react'

// Only a fresh selection switches the slot. Loading an old document, reordering
// slides or explicitly switching back to SAMPLE must keep the saved choice.
export const HomeImageField: UploadFieldClientComponent = (props) => {
  const { path, readOnly } = props
  const field = useFormFields(([fields]) => fields[path])
  const parent = path.slice(0, path.lastIndexOf('.'))
  const alt = useFormFields(([fields]) => fields[parent + '.alt']?.value)
  const dispatch = useFormFields(([, dispatch]) => dispatch)
  const previous = useRef({ path, value: field?.value })
  useEffect(() => {
    const last = previous.current
    const value = field?.value
    previous.current = { path, value }
    if (readOnly || !value || last.path !== path || value === last.value) return
    // Removing a file sets null. Selecting the original file again is a real edit.
    if (value === field.initialValue && last.value !== null) return
    // Preserve a deliberate override when the editor reselects the original image.
    if (alt && value !== field.initialValue) dispatch({ type: 'UPDATE', path: parent + '.alt', value: '' })
    dispatch({
      type: 'UPDATE',
      path: parent + '.status',
      value: 'approved',
    })
  }, [alt, dispatch, field, parent, path, readOnly])
  return <UploadField {...props} />
}
