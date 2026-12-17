// 全站设置（技术方案 3.2）：品牌、联系方式、社交媒体、公共组件文案、客服、邮件、统计和默认 SEO
import type { Field, NumberField, TextFieldSingleValidation } from 'payload'

import { textGroup, type TextDefs } from '@/content/defineTexts'
import {
  AUTO_REPLY_TEXTS,
  BLUE_PANEL_TEXTS,
  CONTACT_BAND_TEXTS,
  FLOATING_TEXTS,
  FORM_TEXTS,
  NAV_TEXTS,
  RED_PANEL_TEXTS,
  SEO_TEXTS,
  WHATSAPP_TEXTS,
} from '@/content/texts'
import { at, textStyleField } from '@/fields'
import { PATHS } from '@/hooks/revalidate'
import { BREADCRUMB_FONT_SIZE_MAX, BREADCRUMB_FONT_SIZE_MIN, TEXT_STYLE_FONTS } from '@/lib/constants'

import { editableGlobal } from './helpers'

const validateUrl: TextFieldSingleValidation = (value) => {
  if (!value) return true
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? true : '请填写以 https:// 开头的网址'
  } catch {
    return '请填写完整网址，例如 https://www.facebook.com/yourpage'
  }
}

const social = (name: string, label: string) => ({
  name,
  type: 'text' as const,
  label,
  validate: validateUrl,
  admin: { description: at('页脚 › Follow Us', '留空则不显示该图标') },
})

const headerPosition = (name: 'logo' | 'nav', defaultValue: 'left' | 'right'): Field[] => [
  {
    name: `${name}Align`,
    type: 'select',
    label: '横向位置',
    defaultValue,
    options: [
      { label: '居左', value: 'left' },
      { label: '居中', value: 'center' },
      { label: '居右', value: 'right' },
      { label: '自由位置', value: 'custom' },
    ],
  },
  {
    name: `${name}Position`,
    type: 'number',
    label: '自由位置（%）',
    min: 0,
    max: 100,
    defaultValue: 50,
    admin: {
      condition: (_data, siblings) => siblings?.[`${name}Align`] === 'custom',
      description: '0 靠左，50 居中，100 靠右。',
    },
  },
]

const logoSizeControl = (fallback: number, description: string): NumberField['admin'] => ({
  description,
  custom: { rangeNumberInput: true, rangeFallback: fallback },
  components: { Field: '@/admin/components/RangeField#RangeField' },
})

const fontHint = { Description: '@/admin/components/TextStyleField#FontDefaultsDescription' }

// Prefer the primary desktop page order when a shared text group also appears in popups.
function orderedTexts<T extends TextDefs>(defs: T, first: readonly (keyof T & string)[]): TextDefs {
  return Object.fromEntries([...new Set<string>([...first, ...Object.keys(defs)])].map((name) => [name, defs[name]]))
}

const navInHeaderOrder = {
  home: NAV_TEXTS.home,
  products: ['导航第 2 项', NAV_TEXTS.products[1]],
  about: ['导航第 3 项', NAV_TEXTS.about[1]],
  cases: NAV_TEXTS.cases,
  blog: NAV_TEXTS.blog,
  contact: NAV_TEXTS.contact,
} as const satisfies TextDefs

const formInPageOrder = orderedTexts(FORM_TEXTS, [
  'requiredNote', 'productPrefill',
  'nameLabel', 'namePlaceholder', 'emailLabel', 'emailPlaceholder', 'countryLabel', 'countryOptionalLabel', 'countryPlaceholder',
  'phoneLabel', 'phonePlaceholder', 'companyLabel', 'companyPlaceholder',
  'productLabel', 'productPlaceholder', 'productPagePlaceholder', 'requirementsLabel', 'requirementsPlaceholder',
  'captchaPrompt', 'captchaFailed', 'errorSummary', 'submitInquiry', 'submitMessage', 'sending', 'privacyNote', 'privacyLinkText',
])

export const SiteSettings = editableGlobal({
  slug: 'site-settings',
  label: '全站设置',
  group: '全站设置',
  refresh: [PATHS.everything],
  description: '这里的联系方式是全站唯一来源，会同步到顶栏、页脚、联系页、弹窗和悬浮栏',
  // The same brand and contact fields appear in several places. Keep one editor at their first appearance.
  fields: [
    {
      type: 'collapsible',
      label: '顶栏与共用联系方式',
      fields: [
        { name: 'email', type: 'email', label: '业务邮箱', admin: { description: at('顶栏、页脚、联系页、邮箱弹层') } },
        textStyleField('email', '业务邮箱'),
        {
          name: 'whatsapp',
          type: 'text',
          label: 'WhatsApp 号码',
          validate: (value: string | null | undefined) =>
            !value || /^\+?[0-9 ()-]{6,24}$/.test(value) ? true : '请填写带国际区号的号码，如 +86 138 0000 0000',
          admin: { description: at('顶栏、页脚、联系页、提交成功页、手机底部按钮条', '带国际区号；点击时打开 WhatsApp 对话') },
        },
        textStyleField('whatsapp', 'WhatsApp 号码'),
        { name: 'phone', type: 'text', label: '电话', admin: { description: at('页脚、联系页、电话弹层', '带国际区号，如 +86 138 0000 0000') } },
        textStyleField('phone', '电话'),
        { name: 'address', type: 'textarea', label: '地址', admin: { description: at('页脚、联系页') } },
        textStyleField('address', '地址'),
        { name: 'officeHours', type: 'text', label: '办公时间', admin: { description: at('联系页', '建议注明时区，如 Mon–Sat, 9:00–18:00 (GMT+8)') } },
        textStyleField('officeHours', '办公时间'),
      ],
    },
    {
      type: 'collapsible',
      label: '页眉品牌与导航',
      fields: [
        {
          name: 'logo',
          type: 'upload',
          relationTo: 'media',
          label: 'Logo',
          filterOptions: { mimeType: { contains: 'image' } },
          admin: { description: at('页头、页脚、蓝色在线沟通面板', '横版 Logo 建议透明 PNG，主体约 450 × 135 px，四周少留空白。已上传的图片可在下方调整显示大小。') },
        },
        { name: 'companyName', type: 'text', label: '公司英文名', admin: { description: at('页头 Logo 旁、页脚、首页公司数据通栏、邮件署名') } },
        textStyleField('companyName', '公司英文名'),
        textGroup('navLabels', '菜单文案', '页头导航（按展示顺序）和页脚 Quick Links', navInHeaderOrder, { styled: true }),
        {
          name: 'headerLayout',
          type: 'group',
          label: '页眉 Logo 大小与布局',
          admin: { description: '应用到全站页眉。建议电脑图案约 150 × 45 px、手机约 110 × 33 px，可通过右侧实时预览检查。' },
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'logoHeight', type: 'number', label: '电脑端 Logo 高度（px）', min: 16, max: 160, admin: logoSizeControl(44, '留空为 44 px。') },
                { name: 'logoMobileHeight', type: 'number', label: '手机端 Logo 高度（px）', min: 16, max: 96, admin: logoSizeControl(32, '留空为 32 px。') },
              ],
            },
            {
              name: 'logoZoom',
              type: 'number',
              label: '放大 Logo 图案（%）',
              min: 100,
              max: 400,
              admin: logoSizeControl(100, '留空为 100%。当前带留白的 Logo 可试 245%，电脑高度 52 px、手机高度 38 px。放大后图片居中，超出设定高度的部分会裁去。'),
            },
            { type: 'collapsible', label: 'Logo 位置', fields: headerPosition('logo', 'left') },
            {
              type: 'collapsible',
              label: '导航位置与大小',
              fields: [
                ...headerPosition('nav', 'right'),
                {
                  type: 'row',
                  fields: [
                    { name: 'navFontSize', type: 'number', label: '导航字号（px）', min: 10, max: 36, admin: { components: fontHint } },
                    { name: 'navGap', type: 'number', label: '菜单项间距（px）', min: 0, max: 48, admin: { description: '留空使用桌面 17 px、手机 0 px。' } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      name: 'breadcrumbLayout',
      type: 'group',
      label: '面包屑导航',
      admin: { description: '适用于产品页等内页的 Home / Products 路径。留空沿用当前样式。可在右侧预览点击 Products 查看。' },
      fields: [
        {
          name: 'font',
          type: 'select',
          label: '面包屑字体',
          options: TEXT_STYLE_FONTS.filter(({ value }) => value !== '').map(({ label, value }) => ({ label, value })),
          admin: { placeholder: '默认字体（见下方）', components: fontHint },
        },
        {
          type: 'row',
          fields: [
            { name: 'fontSize', type: 'number', label: '电脑端字号（px）', min: BREADCRUMB_FONT_SIZE_MIN, max: BREADCRUMB_FONT_SIZE_MAX, admin: { components: fontHint } },
            { name: 'fontSizeMobile', type: 'number', label: '手机端字号（px）', min: BREADCRUMB_FONT_SIZE_MIN, max: BREADCRUMB_FONT_SIZE_MAX, admin: { components: fontHint } },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: '询盘表单',
      admin: { initCollapsed: true },
      fields: [textGroup('formTexts', '表单文案', '联系页、产品页、联系弹窗和离线留言；按页面表单的顺序排列', formInPageOrder, { styled: true })],
    },
    {
      type: 'collapsible',
      label: '页脚上方报价引导条',
      admin: { initCollapsed: true },
      fields: [textGroup('contactBand', '报价引导条', '所有页面的页脚上方', CONTACT_BAND_TEXTS, { styled: true })],
    },
    {
      type: 'collapsible',
      label: '页脚品牌简介',
      admin: { initCollapsed: true },
      fields: [
        { name: 'footerIntro', type: 'textarea', label: '页脚简介', admin: { description: at('页脚 › 品牌区') } },
        textStyleField('footerIntro', '页脚简介'),
      ],
    },
    {
      type: 'collapsible',
      label: '社交媒体',
      admin: { initCollapsed: true },
      fields: [
        social('facebook', 'Facebook'),
        social('instagram', 'Instagram'),
        social('tiktok', 'TikTok'),
        social('youtube', 'YouTube'),
        social('linkedin', 'LinkedIn'),
      ],
    },
    {
      type: 'collapsible',
      label: '右侧悬浮栏与客服文案',
      admin: { initCollapsed: true },
      fields: [
        textGroup('floatingTools', '右侧悬浮栏', '右侧悬浮栏从上往下的提示文字', orderedTexts(FLOATING_TEXTS, ['email', 'phone', 'contact', 'chat', 'top', 'blue']), { styled: true }),
        textGroup('redPanel', '红色在线服务窗口', '悬浮栏第 4 个按钮打开的窗口', orderedTexts(RED_PANEL_TEXTS, ['title', 'connecting', 'onlineStatus', 'offlineStatus', 'welcome', 'onlineText', 'startChat', 'opening', 'chatPrivacy', 'offlineText', 'failedText', 'formTitle']), { styled: true }),
        textGroup('bluePanel', '蓝色在线沟通面板', '悬浮栏第 6 个按钮打开的欢迎面板', orderedTexts(BLUE_PANEL_TEXTS, ['welcome', 'enterChat', 'connecting', 'privacy', 'failedText', 'failedButton']), { styled: true }),
      ],
    },
    {
      type: 'collapsible',
      label: '在线客服连接（tawk.to）',
      admin: { initCollapsed: true },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'tawkPropertyId', type: 'text', label: 'tawk.to Property ID', admin: { width: '50%', description: at('红色在线服务窗口、蓝色在线沟通面板接入的在线客服；不填时按离线处理', '在 tawk.to 后台 Administration › Chat Widget 中查看') } },
            { name: 'tawkWidgetId', type: 'text', label: 'tawk.to Widget ID', admin: { width: '50%', description: at('同上', '通常为 default 或一串字符') } },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'WhatsApp 预填消息',
      admin: { initCollapsed: true },
      fields: [textGroup('whatsappTexts', 'WhatsApp', '点击 WhatsApp 链接时预填的第一句话（不含客户信息）', WHATSAPP_TEXTS)],
    },
    {
      type: 'collapsible',
      label: '询盘邮件',
      admin: { initCollapsed: true },
      fields: [
        { name: 'notifyEmail', type: 'email', label: '询盘通知邮箱', admin: { description: at('不在前台显示', '新询盘通知发到这个邮箱（1 个）') } },
        textGroup('autoReply', '客户自动回复', '提交询盘后发给客户的确认邮件', AUTO_REPLY_TEXTS),
      ],
    },
    {
      type: 'collapsible',
      label: '统计、收录与安全',
      admin: { initCollapsed: true },
      fields: [
        {
          name: 'allowIndexing',
          type: 'checkbox',
          label: '允许搜索引擎收录',
          defaultValue: false,
          admin: { description: '主要页面内容录入完成前保持不勾选（全站 noindex）；录入完成后勾选并发布，再到 Search Console 提交网站地图（技术方案 8.1）。测试环境始终不收录。' },
        },
        {
          name: 'gtmId',
          type: 'text',
          label: 'GTM 容器编号',
          validate: (value: string | null | undefined) => (!value || /^GTM-[A-Z0-9]+$/.test(value) ? true : '格式应为 GTM-XXXXXXX（大写字母和数字），在 Google 跟踪代码管理器后台右上角可以看到'),
          admin: { description: at('不在页面上显示，用于加载统计代码', 'GA4 和以后的广告转化都在 GTM 里配置') },
        },
        {
          type: 'row',
          fields: [
            { name: 'turnstileEnabled', type: 'checkbox', label: '开启人机验证（Cloudflare Turnstile）', defaultValue: false, admin: { width: '50%', description: '垃圾询盘仍然很多时再开启；需同时在环境变量里配置密钥' } },
            { name: 'turnstileSiteKey', type: 'text', label: 'Turnstile Site Key', admin: { width: '50%', description: at('询盘表单里的人机验证框（开启人机验证后显示）') } },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: '默认 SEO 与网站图标',
      admin: { initCollapsed: true },
      fields: [
        textGroup('seoTexts', '默认 SEO', '浏览器标签标题和搜索结果描述', SEO_TEXTS),
        {
          name: 'defaultOgImage',
          type: 'upload',
          relationTo: 'media',
          label: '默认分享图',
          filterOptions: { mimeType: { contains: 'image' } },
          admin: { description: at('分享到社交平台时的预览图', '1200×630；页面没有单独设置时使用') },
        },
        {
          type: 'row',
          fields: [
            { name: 'favicon', type: 'upload', relationTo: 'media', label: '网站图标', filterOptions: { mimeType: { equals: 'image/png' } }, admin: { width: '50%', description: at('浏览器标签页上的小图标', '正方形 PNG，至少 48×48') } },
            { name: 'appleTouchIcon', type: 'upload', relationTo: 'media', label: '苹果触屏图标', filterOptions: { mimeType: { equals: 'image/png' } }, admin: { width: '50%', description: at('苹果设备添加到主屏幕时的图标', '180×180 PNG') } },
          ],
        },
      ],
    },
  ],
})
