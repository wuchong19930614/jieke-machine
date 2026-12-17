import type { PhrasingContent, Root } from 'mdast'

// Only split soft breaks in prose. Markdown already handles hard breaks, paragraphs and code.
export function preserveTextBreaks() {
  return (root: Root) => {
    function visit(children: Root['children']) {
      for (let index = children.length - 1; index >= 0; index--) {
        const node = children[index]
        if ('children' in node) visit(node.children)
        if (node.type !== 'text' || !/[\r\n]/.test(node.value)) continue
        const lines: PhrasingContent[] = []
        for (const [i, value] of node.value.split(/\r\n?|\n/).entries()) {
          if (i) lines.push({ type: 'break' })
          if (value) lines.push({ type: 'text', value })
        }
        children.splice(index, 1, ...lines)
      }
    }
    visit(root.children)
  }
}
