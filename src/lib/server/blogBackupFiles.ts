import { digest } from './blogFiles'
import type { BlogBundle } from './blogLegacyExport'
import { type BlogRepository, emptyBlogState } from './blogRepository'

export async function exportBlogBundle(repo: BlogRepository): Promise<BlogBundle> {
  const state = await repo.state()
  const hashes = [...new Set(Object.values(state.articles).flatMap((post) => post.versions.map((version) => version.body)))].sort()
  const bodies: Record<string, string> = {}
  for (const hash of hashes) bodies[hash] = await repo.body(hash)
  return { state, bodies }
}

export async function restoreBlogBundle(repo: BlogRepository, bundle: BlogBundle) {
  const { state, bodies } = bundle
  if (state.schema !== 1) throw new Error('Invalid blog bundle schema')
  const required = new Set(Object.values(state.articles).flatMap((post) => post.versions.map((version) => version.body)))
  for (const hash of required) {
    if (typeof bodies[hash] !== 'string' || digest(bodies[hash]) !== hash) throw new Error('Invalid or missing bundle body: ' + hash)
  }
  const fingerprint = digest(JSON.stringify(bundle))
  for (const hash of required) await repo.storeBody(bodies[hash])
  return repo.mutate('restore:' + fingerprint, fingerprint, (current) => {
    if (JSON.stringify(current) !== JSON.stringify(emptyBlogState())) throw new Error('BLOG_DESTINATION_NOT_EMPTY')
    Object.assign(current, structuredClone(state))
    return {
      articles: Object.keys(state.articles).length, categories: Object.keys(state.categories).length,
      versions: Object.values(state.articles).reduce((total, item) => total + item.versions.length, 0), events: state.events.length,
    }
  })
}
