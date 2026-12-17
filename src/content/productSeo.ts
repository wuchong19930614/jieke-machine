import { HOME_PRODUCT_COPY } from './homepage'

// V1.0.3 PROD001–005. Keep real URLs and respect renamed products.
const products = new Map([
  ['spicy-bar-production-line', ['Spicy Bar Production Line', 'Latiao Production Line', 'For a spicy snack production line, specify your dough, strip shape and seasoning method so the forming and cutting stages can be matched.']],
  ['3123', ['Fruits and Vegetables Production Line', 'Fruit and Vegetable Processing Line', 'For a vegetable processing line, specify the crop, cut and packing method. A fruit processing line may need different washing and preparation steps.']],
  ['123', ['Garlic Processing Production Line', 'Garlic Processing Line', 'Specify whether you need whole peeled cloves, slices or paste. The finished form determines which steps follow peeling and sorting.']],
  ['food-drying-production-line', ['', 'Food Drying Production Line', 'To select an industrial food dryer, share the product thickness, starting moisture and target moisture after drying.']],
  ['tornado-cutting-machine', ['', 'Tornado Cutting Machine', 'For vegetable shredding, share the raw vegetable, the strip width you need and how you plan to cook or pack the finished product.']],
])

export function productCopy(slug: string, name: string) {
  const entry = products.get(slug)
  if (!entry) return
  const [legacy, title, guidance] = entry
  const aliases = [legacy, title, HOME_PRODUCT_COPY.get(slug)?.title]
  if (slug === 'spicy-bar-production-line') aliases.push('Spicy Snack Production Line')
  if (!name.trim() || !aliases.includes(name.trim())) return
  return { title, guidance, summary: HOME_PRODUCT_COPY.get(slug)?.summary }
}

export function meaningful(text?: string | null) {
  const value = text?.trim()
  return value && /\p{L}/u.test(value) ? value : undefined
}
