import { optionalLines } from '@/lib/server/publicLines'
import { listRoots, otherKey, machineKey } from '@/lib/listGroups'
import { ListGroupEditor } from './ListGroupEditor'

export async function ListGroups() {
  const catalog = await optionalLines()
  const roots = listRoots(catalog?.categories ?? [], null)
  return <ListGroupEditor groups={[
    ...roots,
    { key: otherKey, title: 'Production Lines', description: '' },
    { key: machineKey, title: 'Standalone Machines', description: '' },
  ]} />
}
