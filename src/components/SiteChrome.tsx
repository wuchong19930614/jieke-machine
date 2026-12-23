import { optionalLines } from '@/lib/server/publicLines'
import { listRoots } from '@/lib/listGroups'
import { getProductsPage, isDraft } from '@/lib/data'
// 全站公共组件：顶栏、页头、报价引导条、页脚、手机底部按钮条（技术方案 4.2）
import { ChevronRight, Cog, Factory, Layers, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import Link from 'next/link'
import { imageAlt } from '@/content/imageAlt'
import type { CSSProperties } from 'react'

import { UI_FOOTER } from '@/content/texts'
import { fill } from '@/content/defineTexts'
import type { Settings, UiTexts } from '@/lib/data'
import { globalDoc } from '@/lib/locate'
import type { Locator } from '@/lib/locator'
import { groupProducts } from '@/lib/productCategories'
import type { Product } from '@/payload-types'
import { HeaderLayout } from './client/HeaderLayout'
import { OpenOverlayButton } from './client/UiProvider'
import { WhatsAppLink } from './client/WhatsAppLink'
import { SOCIAL_ICONS } from './SocialIcons'
import { SiteNav } from './client/SiteNav'

const S = globalDoc('site-settings')
const U = globalDoc('ui-texts')

type ChromeProps = { settings: Settings; ui: UiTexts; L: Locator }

function boundedNumber(value: number | null | undefined, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback
}

function horizontalPosition(align: string | null | undefined, custom: number | null | undefined, fallback: number) {
  if (align === 'left') return 0
  if (align === 'center') return 50
  if (align === 'right') return 100
  if (align === 'custom') return boundedNumber(custom, 0, 100, 50)
  return fallback
}

export function TopBar({ settings, ui, L }: ChromeProps) {
  const email = fill(ui.topBar.email, { businessEmail: settings.email })
  const whatsapp = fill(ui.topBar.whatsapp, { whatsapp: settings.whatsapp })
  return (
    <div className="lp-top">
      {/* 标语被隐藏时保留空位，联系方式仍靠右 */}
      <span className="lp-top__tagline" {...(ui.topBar.tagline ? L(U, 'topBar.tagline') : {})}>
        {ui.topBar.tagline}
      </span>
      <span className="lp-top__contact">
        {email ? (
          <a href={`mailto:${settings.email}`} data-track="click_email" data-track-location="top_bar" {...L(S, 'email')}>
            <span {...L(U, 'topBar.email')}>{email}</span>
          </a>
        ) : null}
        {whatsapp ? (
          <WhatsAppLink
            number={settings.whatsapp}
            message={settings.whatsappTexts.message}
            productMessage={settings.whatsappTexts.productMessage}
            aria-label={ui.common.whatsappAria}
            data-track="click_whatsapp"
            data-track-location="top_bar"
            {...L(S, 'whatsapp')}
          >
            <span {...L(U, 'topBar.whatsapp')}>{whatsapp}</span>
          </WhatsAppLink>
        ) : null}
      </span>
    </div>
  )
}

export async function SiteHeader({ settings, ui, L, products }: ChromeProps & { products: Product[] }) {
  const layout = settings.raw.headerLayout
  const logoZoom = boundedNumber(layout?.logoZoom, 100, 400, 100) / 100
  const logoImage = settings.logo?.url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={settings.logo.url} alt={imageAlt(settings.logo) || settings.companyName} width={settings.logo.width ?? undefined} height={settings.logo.height ?? undefined} />
  ) : null
  const logoPosition = horizontalPosition(layout?.logoAlign, layout?.logoPosition, 0)
  const navPosition = horizontalPosition(layout?.navAlign, layout?.navPosition, 100)
  const flow = logoPosition === 0 && navPosition === 100 ? 'inline'
    : logoPosition === 100 && navPosition === 0 ? 'reverse'
    : 'stacked'
  const style = {
    '--header-logo-height': `${boundedNumber(layout?.logoHeight, 16, 160, 44)}px`,
    '--header-logo-mobile-height': `${boundedNumber(layout?.logoMobileHeight, 16, 96, 32)}px`,
    '--header-logo-zoom': logoZoom,
    '--header-logo-start': `${logoPosition}fr`,
    '--header-logo-end': `${100 - logoPosition}fr`,
    '--header-nav-start': `${navPosition}fr`,
    '--header-nav-end': `${100 - navPosition}fr`,
    '--header-nav-size': layout?.navFontSize == null ? undefined : `${boundedNumber(layout.navFontSize, 10, 36, 14)}px`,
    '--header-nav-gap': layout?.navGap == null ? undefined : `${boundedNumber(layout.navGap, 0, 48, 17)}px`,
  } as CSSProperties
  const items = [
    { href: '/', key: 'home' as const },
    { href: '/about/', key: 'about' as const },
    { href: '/products/', key: 'products' as const },
    { href: '/case-studies/', key: 'cases' as const },
    { href: '/blog/', key: 'blog' as const },
    { href: '/contact/', key: 'contact' as const },
  ].map((item) => ({ href: item.href, label: settings.nav[item.key], locate: L(S, `navLabels.${item.key}`) }))
  const categories = (await optionalLines())?.categories ?? []
  const roots = listRoots(categories, categories.length ? (await getProductsPage(await isDraft())).listTexts?.productionLinesStyle : null)
  const productGroups = groupProducts(products).map(({ value, label, products: entries }) => value === "production-lines" && roots.length ? { label, href: '/products/#production-lines', products: roots.map(g => ({ href: '/products/#' + g.key, label: g.title })) } : ({
    label,
    href: `/products/#${value}`,
    products: entries.map(({ slug, name }) => ({ href: `/products/${slug}/`, label: name })),
  }))
  return (
    <HeaderLayout flow={flow} style={style}>
      <div className="lp-header__brand">
        <Link href="/" className="lp-logo" aria-label={fill(ui.common.logoAlt, { companyName: settings.companyName }) || 'Home'} {...L(S, 'logo')}>
          {logoImage && logoZoom > 1 ? <div className="lp-logo__crop">{logoImage}</div> : logoImage}
          {settings.companyName ? <span {...L(S, 'companyName')}>{settings.companyName}</span> : null}
        </Link>
      </div>
      <div className="lp-header__navigation">
        <SiteNav items={items} productGroups={productGroups} texts={ui.common} menuLocate={L(U, 'common.menu')} />
      </div>
    </HeaderLayout>
  )
}

export function ContactBand({ settings, L }: Omit<ChromeProps, 'ui'>) {
  const t = settings.contactBand
  // 标题、说明、按钮都隐藏时整条不显示
  if (!t.title && !t.text && !t.buttonText) return null
  return (
    <div className="lp-contact-band">
      <div>
        {t.title ? <h2 {...L(S, 'contactBand.title')}>{t.title}</h2> : null}
        {t.text ? <p {...L(S, 'contactBand.text')}>{t.text}</p> : null}
      </div>
      {t.buttonText ? (
        <Link href="/contact/" className="lp-action" {...L(S, 'contactBand.buttonText')}>
          {t.buttonText}
        </Link>
      ) : null}
    </div>
  )
}

const SOCIAL = [
  { key: 'facebook', label: 'Facebook' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'linkedin', label: 'LinkedIn' },
] as const

export function SiteFooter({ settings, ui, L }: ChromeProps) {
  const f = ui.footer
  const year = new Date().getFullYear()
  const copyright = f.copyright === UI_FOOTER.copyright[1]
    ? ''
    : fill(f.copyright, { year, companyName: settings.companyName })
  const zoom = boundedNumber(settings.raw.headerLayout?.logoZoom, 100, 400, 100) / 100
  const socials = SOCIAL.filter((s) => settings.social[s.key])
  const lines = [
    { key: 'email', icon: Mail, text: fill(f.email, { businessEmail: settings.email }), href: `mailto:${settings.email}`, track: 'click_email' },
    { key: 'phone', icon: Phone, text: fill(f.phone, { phone: settings.phone }), href: `tel:${settings.phone.replace(/[^\d+]/g, '')}`, track: 'click_phone' },
    { key: 'whatsapp', icon: MessageCircle, text: fill(f.whatsapp, { whatsapp: settings.whatsapp }), whatsapp: true },
    { key: 'address', icon: MapPin, text: fill(f.address, { address: settings.address }) },
  ].filter((line) => line.text)
  return (
    <footer className="lp-footer">
      <div className="lp-footer-grid">
        <div>
          {settings.logo?.url ? (
            <Link href="/" className="lp-footer-logo" {...L(S, 'logo')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={settings.logo.url} alt={imageAlt(settings.logo) || settings.companyName || 'JETCO'}
                style={{ height: 50 * zoom }} width={settings.logo.width ?? undefined} height={settings.logo.height ?? undefined} />
            </Link>
          ) : settings.companyName ? <h3 {...L(S, 'companyName')}>{settings.companyName}</h3> : null}
          {settings.footerIntro ? (
            <p className="lp-footer-intro" {...L(S, 'footerIntro')}>
              {settings.footerIntro}
            </p>
          ) : null}
          <ul className="lp-capabilities">
            <li><Factory aria-hidden="true" />Factory</li>
            <li><Cog aria-hidden="true" />Engineering</li>
            <li><Layers aria-hidden="true" />Turnkey Solutions</li>
          </ul>
        </div>
        <div className="lp-footer-links">
          <h3 {...L(U, 'footer.quickLinks')}>{f.quickLinks}</h3>
          <ul>
            {(
              [
                ['/', 'home'],
                ['/about/', 'about'],
                ['/products/', 'products'],
                ['/case-studies/', 'cases'],
                ['/contact/', 'contact'],
              ] as const
            ).map(([href, key]) => (
              <li key={href}>
                <Link href={href} {...L(S, `navLabels.${key}`)}>
                  <ChevronRight size={14} aria-hidden="true" />{settings.nav[key]}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 {...L(U, 'footer.contact')}>{f.contact}</h3>
          <ul className="lp-footer-contacts">
            {lines.map((line) => (
              <li key={line.key} {...L(S, line.key)}>
                <line.icon size={18} aria-hidden="true" />
                {line.whatsapp ? (
                  <WhatsAppLink
                    number={settings.whatsapp}
                    message={settings.whatsappTexts.message}
                    productMessage={settings.whatsappTexts.productMessage}
                    aria-label={ui.common.whatsappAria}
                    data-track="click_whatsapp"
                    data-track-location="footer"
                  >
                    <span {...L(U, `footer.${line.key}`)}>{line.text}</span>
                  </WhatsAppLink>
                ) : line.href ? (
                  <a href={line.href} data-track={line.track} data-track-location="footer">
                    <span {...L(U, `footer.${line.key}`)}>{line.text}</span>
                  </a>
                ) : (
                  <span style={{ whiteSpace: 'pre-line' }} {...L(U, `footer.${line.key}`)}>{line.text}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
        {socials.length ? (
          <div>
            <h3 {...L(U, 'footer.followUs')}>{f.followUs}</h3>
            <div className="lp-social">
              {socials.map(({ key, label }) => {
                const Icon = SOCIAL_ICONS[key]
                return (
                  <a key={key} href={settings.social[key]} target="_blank" rel="noopener noreferrer" aria-label={`${label} ${ui.common.opensNewTab}`} {...L(S, key)}>
                    <Icon />
                  </a>
                )
              })}
            </div>
          </div>
        ) : null}
      </div>
      <div className="lp-copyright">
        <span {...L(U, 'footer.copyright')}>{copyright || `© ${year} JETCO. All Rights Reserved.`}</span>
        <span className="lp-legal">
          <Link href="/privacy-policy/" {...L(U, 'footer.privacyPolicy')}>
            {f.privacyPolicy}
          </Link>
          <Link href="/cookie-notice/" {...L(U, 'footer.cookieNotice')}>
            {f.cookieNotice}
          </Link>
          <OpenOverlayButton overlay="cookie" className="lp-footer-button" {...L(U, 'footer.cookieSettings')}>
            {f.cookieSettings}
          </OpenOverlayButton>
        </span>
      </div>
      <svg className="lp-footer-wave" viewBox="0 0 1440 52" preserveAspectRatio="none" aria-hidden="true">
        <path opacity=".1" d="M0 8 Q270 68 710 28 T1440 20 V52 H0Z" />
        <path opacity=".16" d="M0 32 Q310 2 710 38 T1440 10 V52 H0Z" />
        <path opacity=".65" d="M0 46 Q300 25 720 46 T1440 29 V52 H0Z" />
      </svg>
    </footer>
  )
}

export function MobileBar({ settings, ui, L, quoteHref = '/contact/' }: ChromeProps & { quoteHref?: string }) {
  return (
    <div className="lp-mobile-bar">
      <Link href={quoteHref} className="lp-action" {...L(U, 'mobileBar.quote')}>
        {ui.mobileBar.quote}
      </Link>
      {settings.whatsapp ? (
        <WhatsAppLink
          number={settings.whatsapp}
          message={settings.whatsappTexts.message}
          productMessage={settings.whatsappTexts.productMessage}
          className="lp-outline"
          aria-label={ui.common.whatsappAria}
          data-track="click_whatsapp"
          data-track-location="mobile_bar"
          {...L(U, 'mobileBar.whatsapp')}
        >
          <MessageCircle size={16} aria-hidden="true" /> {ui.mobileBar.whatsapp}
        </WhatsAppLink>
      ) : null}
    </div>
  )
}
