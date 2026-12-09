import type { MetadataRoute } from 'next'

const XML = '<?xml version="1.0" encoding="UTF-8"?>'
const NS = 'http://www.sitemaps.org/schemas/sitemap/0.9'
const escapeXml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function sitemapUrls(entries: MetadataRoute.Sitemap) {
  return xmlResponse('urlset', entries.map(({ url, lastModified }) =>
    '<url><loc>' + escapeXml(url) + '</loc>' +
    (lastModified ? '<lastmod>' + new Date(lastModified).toISOString() + '</lastmod>' : '') + '</url>'))
}

export function sitemapIndex(urls: string[]) {
  return xmlResponse('sitemapindex', urls.map((url) => '<sitemap><loc>' + escapeXml(url) + '</loc></sitemap>'))
}

function xmlResponse(tag: string, entries: string[]) {
  return new Response(XML + '<' + tag + ' xmlns="' + NS + '">' + entries.join('') + '</' + tag + '>', {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  })
}
