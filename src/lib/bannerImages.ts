import type { HomePage } from '@/payload-types'

type Slide = NonNullable<NonNullable<HomePage['banners']>['slides']>[number]

// The selected file is authoritative, including when an editor replaces it in place.
export function versionedImage(file: Slide['desktopImage']) {
  if (!file || typeof file !== 'object' || !file.url) return null
  const url = file.updatedAt
    ? file.url + (file.url.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(file.updatedAt)
    : file.url
  return { ...file, url }
}

export function bannerImages(slide: Slide) {
  const mobile = versionedImage(slide.mobileImage)
  return { desktop: versionedImage(slide.desktopImage) ?? mobile, mobile }
}
