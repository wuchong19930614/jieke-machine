import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { CaseCard } from '@/components/CaseCard'
import type { Case } from '@/payload-types'

function render(variant: 'featured' | 'list' | 'related', coverCaption?: string) {
  const item = { id: 1, title: 'Case', slug: 'case', summary: 'Project overview', coverCaption } as Case
  return renderToStaticMarkup(
    createElement(CaseCard, { item, draft: false, L: (_, path) => ({ 'data-locate': path }), variant, buttonText: '', ratio: '3/2' }),
  )
}

it.each(['featured', 'list', 'related'] as const)('shows both independent texts on %s cards', variant => {
  const html = render(variant, 'Site photo')
  expect(html).toContain('data-locate="coverCaption">Site photo</p>')
  expect(html).toContain('data-locate="summary">Project overview</p>')
})

it.each([undefined, ' Project overview '])('keeps exactly one summary for caption %s', caption => {
  const html = render('list', caption)
  expect(html.split('Project overview')).toHaveLength(2)
  expect(html).toContain('data-locate="summary"')
})
