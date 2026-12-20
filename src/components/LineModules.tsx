import Link from 'next/link'
import type { ComponentProps } from 'react'
import { imageAlt } from '@/content/imageAlt'
import { getProducts } from '@/lib/data'
import type { Line } from '@/lib/productionLines'
import { productCategory } from '@/lib/productCategories'
import type { lineImages } from '@/lib/server/publicLines'
import { youtubeId } from '@/lib/youtube'
import { Img } from './Img'
import { VideoEmbed } from './client/VideoEmbed'
import styles from './ProductionLines.module.css'

type Props = { line: Line; image: Awaited<ReturnType<typeof lineImages>> }
function Item({ row, image }: Pick<Props, 'image'> & { row: Line['materials'][number] }) {
  const photo = image(row.image)
  return (
    <>
      {photo && <Img media={photo} sizes="(max-width: 700px) 100vw, 33vw" ratio="4/3" />}
      <strong>{row.name}</strong>
      {row.description && <p>{row.description}</p>}
    </>
  )
}

export function Workflow({ line, image }: Props) {
  return (
    <ol className={styles.flow}>
      {line.steps.map((step, i) => (
        <li key={i}>
          <Item row={step} image={image} />
          {!!step.branches.length && (
            <div>
              <strong>Further Processing</strong>
              {step.branches.map((b, j) => (
                <div key={j} className={styles.branch}>
                  <Item row={b} image={image} />
                </div>
              ))}
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

export function Materials({ line, image }: Props) {
  return (
    <>
      <h2>Suitable Materials</h2>
      <div className={styles.grid}>
        {line.materials.map((row, i) => (
          <article className={styles.card} key={i}>
            <Item row={row} image={image} />
          </article>
        ))}
      </div>
    </>
  )
}

export async function Equipment({ line, image }: Props) {
  const machines = (await getProducts(false)).filter(
    (p) => productCategory(p.category).value === 'standalone-machine',
  )
  return (
    <>
      <h2>Equipment Configuration</h2>
      <div className={styles.grid}>
        {line.equipment
          .filter((e) => e.visible)
          .map((e, i) => {
            const machine = machines.find((p) => p.id === e.machine)
            return (
              <article className={styles.card} key={i}>
                {!e.image && machine && (
                  <Img
                    media={machine.listImage || machine.heroImage}
                    sizes="(max-width: 700px) 100vw, 33vw"
                    ratio="4/3"
                  />
                )}
                <Item row={e} image={image} />
                {e.model && <p>{e.model}</p>}
                {machine && (
                  <Link className={styles.link} href={'/products/' + machine.slug + '/'}>
                    {machine.name} →
                  </Link>
                )}
              </article>
            )
          })}
      </div>
    </>
  )
}

export function LineVideos({ line, image, texts }: Props & { texts: ComponentProps<typeof VideoEmbed>['texts'] }) {
  return (
    <>
      <h2>Video Showcase</h2>
      <div className={styles.grid}>
        {line.videos
          .filter((v) => v.visible)
          .map((v, i) => {
            const cover = image(v.image)
            return (
              <article key={i} className={styles.card}>
                <h3>{v.name}</h3>
                <VideoEmbed
                  videoId={youtubeId(v.url)!}
                  title={v.name}
                  texts={{ ...texts, playAria: v.name }}
                  cover={cover?.url ? { url: cover.url, alt: imageAlt(cover) } : null}
                />
              </article>
            )
          })}
      </div>
    </>
  )
}
