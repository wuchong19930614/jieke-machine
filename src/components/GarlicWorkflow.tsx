import React from 'react'
import { ArrowRight } from 'lucide-react'
import { lexicalText } from '@/lib/fieldWalk'

// Keep the original rich text intact. Derive the diagram only from recognizable CMS content.
export function GarlicWorkflow({ data }: { data: unknown }) {
  const text = lexicalText(data).replace(/\s+/g, ' ')
  const blocks = (data as { root?: { children?: { type: string; listType?: string; children?: unknown[] }[] } } | null)?.root?.children
  const list = blocks?.find(block => block.type === 'list' && block.listType === 'number')
  const arrows = blocks?.map(lexicalText).find(line => line.includes('→'))
  const sequence = text.match(/\bstarts? with ([^.?!]+)/i)?.[1]
  const steps = (list?.children?.map(lexicalText) ?? arrows?.split('→') ??
    sequence?.split(/,?\s+followed by\s+|,\s*(?:and\s+)?|\s+and\s+/i))
    ?.map(step => step.trim()).filter(Boolean) ?? []
  const outputs = [...text.matchAll(/\bgarlic (slices|paste|powder)\b/gi)]
    .map(([, name]) => 'Garlic ' + name[0].toUpperCase() + name.slice(1).toLowerCase())
  const branches = [...new Set(outputs)]
  if (steps.length < 2 || steps.some(step => step.length > 48)) return null

  return (
    <div className="garlic-flow" data-long={steps.length > 5 || undefined}>
      <ol>
        {steps.map((step, index) => (
          <li key={index}>
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            {step}
            {index < steps.length - 1 && <ArrowRight size={20} aria-hidden="true" />}
          </li>
        ))}
      </ol>
      {branches.length > 0 && (
        <div className="garlic-outputs">
          <strong>Further Processing</strong>
          <ul>{branches.map(name => <li key={name}>{name}</li>)}</ul>
        </div>
      )}
    </div>
  )
}
