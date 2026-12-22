import { expect, it } from 'vitest'
import { caseGallery } from '@/lib/caseGallery'
import { readStoredStyle, typographyStorage, writeStoredStyle } from '@/lib/editorTypographyStorage'
import { galleryPhotos } from '@/components/PhotoGallery'

it.each([1, 2, 3, 4])('preserves %i columns and long text through style changes and resets', columns => {
  const gallery = { columns, description: 'Installation\n\n' + 'Project details. '.repeat(200) }
  const storage = typographyStorage('cases', 'photoDescriptionStyle')
  const styled = writeStoredStyle({ gallery, size: 28 }, { size: 17 }, storage)
  expect(readStoredStyle(styled, storage)).toEqual({ size: 17 })
  expect(readStoredStyle(styled, null)).toEqual({ size: 28 })
  const reset = writeStoredStyle(styled, null, null)
  expect(caseGallery(reset)).toEqual(gallery)
  expect(caseGallery(writeStoredStyle(reset, null, storage))).toEqual(gallery)
})

it('uses automatic columns on legacy and invalid data', () => {
  for (const value of [null, {}, { gallery: { columns: 5, description: 42 } }]) {
    expect(caseGallery(value).columns).toBeUndefined()
    expect(caseGallery(value).description).toBe('')
  }
})

it('keeps sorted captions and adds only distinct legacy media', () => {
  const images = [1, 2, 3].map(id => ({ id, url: '/' + id + '.jpg' }))
  const result = galleryPhotos([{ image: images[1], caption: 'Second' }, { image: images[0], caption: 'First' }], images)
  expect(result.map(r => r.media.id)).toEqual([2, 1, 3])
  expect(result[0].caption).toBe('Second')
})
