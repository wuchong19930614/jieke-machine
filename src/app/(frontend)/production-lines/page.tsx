import { catalogMetadata, LineDirectory } from '@/components/LineDirectory'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => catalogMetadata()
export default function Page() {
  return <LineDirectory />
}
