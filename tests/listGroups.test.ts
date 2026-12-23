// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ListGroupEditor } from '@/admin/components/ListGroupEditor'
import { GroupLinks } from '@/components/client/ProductCategoryNav'
import { writeStoredStyle } from '@/lib/editorTypographyStorage'
import { featuredProducts, groupFor, listRoots, displaySettings, otherKey, hiddenText } from '@/lib/listGroups'
import { blankLine } from '@/lib/productionLines'
import seed from '@/lib/server/lineSeed.json'

let stored: unknown
vi.mock('@payloadcms/ui',()=>({
  useField:()=>({value:stored,setValue:(v:unknown)=>{stored=v}}),
  useForm:()=>({getField:()=>({value:stored})}),
}))
vi.mock('@/admin/components/TextStyleField',()=>({FileTextStyle:()=>null}))

it('uses IDs before legacy links, folds children into active roots and retains unassigned products',()=>{
  const product = { id:7, slug:'123' }
  const link = { ...blankLine(), category:'leafy-vegetable-processing-line' }
  expect(groupFor(product,{categories:seed, lines:{7:link}})).toBe('line-fruit-vegetable-processing-lines')
  expect(groupFor(product,{categories:seed, lines:{}})).toBe('line-garlic-processing-lines')
  expect(groupFor({...product,slug:'renamed'},{categories:seed,lines:{7:link}})).toBe('line-fruit-vegetable-processing-lines')
  expect(groupFor(product,null)).toBe(otherKey)
  expect(listRoots(seed,null)).toHaveLength(3)
})

it('keeps display settings after resetting typography and rejects invalid widths',()=>{
  const settings = { listGroups:{a:{columns:4},b:{columns:8}},size:20 }
  const saved = writeStoredStyle(settings,null,null)
  expect(displaySettings(saved,'a').columns).toBe(4)
  expect(displaySettings(saved,'b').columns).toBe(3)
  expect(hiddenText(writeStoredStyle({listHidden:true},{size:22},null))).toBe(true)
})

it('edits complete names, column counts and image hints, then reads the same navigation label',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  stored={size:24}
  const container=document.createElement('div')
  const root=createRoot(container)
  const groups=listRoots(seed,stored)
  const draw=()=>act(async()=>root.render(createElement(ListGroupEditor,{groups})))
  await draw()
  const title=container.querySelector('input:not([type])')!
  const name='Fruit & Vegetable Processing Lines – Complete Systems'
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(title,name)
  await act(async()=>{title.dispatchEvent(new Event('input',{bubbles:true}))})
  const columns=container.querySelectorAll('select')[1]
  columns.value='4'
  await act(async()=>{columns.dispatchEvent(new Event('change',{bubbles:true}))})
  await draw()
  expect(container.textContent).toContain('960 × 540')
  const links=listRoots(seed,JSON.parse(JSON.stringify(stored)))
  expect(links[0].title).toBe(name)
  expect(links[1].columns).toBe(3)
  expect(stored).toMatchObject({size:24})
  await act(async()=>root.render(createElement(GroupLinks,{links,label:'Production Lines'})))
  const first=container.querySelector('a')!
  expect(first.textContent).toBe(name)
  expect(first.getAttribute('href')).toBe('#'+links[0].key)
  await act(async()=>root.unmount())
  vi.unstubAllGlobals()
})

it('supplements original homepage cards only once per new published group',()=>{
  const categories = [...seed, {...seed[0], id:'new-group', slug:'onion', name:'Onion Processing Lines'}]
  const onion = { ...blankLine(), category:'new-group' }
  const published = {categories,lines:{5:onion,6:onion,7:onion}}
  const rows=[{id:1,slug:'123'},{id:5,slug:'onion-a',showOnHome:false},{id:6,slug:'onion-b'},{id:7,slug:'onion-c'}]
  expect(featuredProducts(rows,published).map(p=>p.id)).toEqual([1,6])
  expect(featuredProducts(rows,null).map(p=>p.id)).toEqual([1])
})
