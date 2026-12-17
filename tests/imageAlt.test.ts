import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import { expect, it } from 'vitest'

import { descriptiveAlt, imageAlt } from '@/content/imageAlt'
import { preserveTextBreaks } from '@/lib/markdownBreaks'

const tomatoes = 'https://yadakycgrq8fw9is.public.blob.vercel-storage.com/media/f5f0ed98-0955-41f3-97fc-17fb4849b8c2/banner%E5%87%80%E8%8F%9C%E5%8A%A0%E5%B7%A5.png'

it('only repairs reviewed objects and the exact obsolete text, preserving editorial corrections', () => {
  const old = 'Fresh-cut Vegetable Processing Line'
  const expected = 'Fresh tomatoes on the vine on a wooden table'
  expect(imageAlt({ url: tomatoes + '?v=2', alt: old })).toBe(expected)
  expect(imageAlt({ url: decodeURIComponent(tomatoes), alt: '123' })).toBe(expected)
  expect(imageAlt({ url: tomatoes, alt: 'Vine tomatoes' })).toBe('Vine tomatoes')
  expect(imageAlt({ url: tomatoes.replace('f5f0ed98', '00000000'), alt: old })).toBe(old)
  expect(imageAlt({ url: tomatoes.replace('.png', '2.png'), alt: '' })).toBe('')
})

it('keeps explicit decorations silent and falls back from blank or unusable overrides', () => {
  expect(imageAlt({ url: tomatoes, usage: 'decorative' }, 'Example')).toBe('')
  expect(imageAlt({ url: tomatoes + '#decorative', alt: 'Tomatoes' })).toBe('')
  expect(imageAlt({ alt: 'Conveyor belt' }, '   ')).toBe('Conveyor belt')
  expect(imageAlt({ alt: 'Conveyor belt' }, 'filename.JPG')).toBe('Conveyor belt')
  expect(imageAlt({ alt: 'Conveyor belt' }, 'Close-up of the blue conveyor')).toBe('Close-up of the blue conveyor')
  for (const text of ['123', ' IMG-2321.webp ', 'picture.jpg?v=2', 'https://example.org/abc']) {
    expect(descriptiveAlt(text)).toBe('')
  }
})

it('preserves Markdown soft breaks without doubling hard breaks or splitting code', () => {
  const children = 'One\nTwo  \nThree\n\nNext\n\n- First\n  Second\n\n' + '~~~\nCode\nBlock\n~~~'
  const html = renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [preserveTextBreaks], children }))
  expect(html).toContain('<p>One<br/>\nTwo<br/>\nThree</p>')
  expect(html).toContain('<p>Next</p>')
  expect(html).toContain('<li>First<br/>\nSecond</li>')
  expect(html).toContain('<pre><code>Code\nBlock\n</code></pre>')
})
