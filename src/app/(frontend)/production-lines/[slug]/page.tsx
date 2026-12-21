import { catalogMetadata, LineDirectory } from '@/components/LineDirectory'

type Props = { params: Promise<{ slug: string }> }
export const dynamic = 'force-dynamic'
export async function generateMetadata({ params }: Props) {
  return catalogMetadata((await params).slug)
}
export default async function Page({ params }: Props) {
  return <LineDirectory slug={(await params).slug} />
}
