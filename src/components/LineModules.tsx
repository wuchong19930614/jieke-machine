import { getProducts } from '@/lib/data'
import { productCategory } from '@/lib/productCategories'
import { EquipmentCards } from './LineCards'
import type { ComponentProps } from 'react'
export { Workflow, Materials, LineVideos } from './LineCards'

export async function Equipment(props: Omit<ComponentProps<typeof EquipmentCards>, 'machines'>) {
  const machines = (await getProducts(false)).filter(
    (p) => productCategory(p.category).value === 'standalone-machine',
  )
  return <EquipmentCards {...props} machines={machines} />
}
