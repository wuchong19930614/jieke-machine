import { APIError } from 'payload'
import { reuseTypographyFields } from '@/lib/editorTypographyStorage'
// 客户案例（技术方案 3.5）
import { homeMedia } from '@/fields/homeMedia'
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, CollectionConfig, Field } from 'payload'

import { isLoggedIn, recordCreateDeleteAccess, recordEditAccess } from '@/access'
import { moduleTitleFields, overrideGroup } from '@/content/overrideFields'
import { UI_CASE_DETAIL } from '@/content/texts'
import { at, imageField, photoGalleryField, ratioFitFields, seoGroup, slugField, textStyleField } from '@/fields'
import { rejectChineseOnPublish } from '@/hooks/publishChecks'
import { PATHS, revalidate } from '@/hooks/revalidate'
import { rememberPublishedSlug, slugRedirectHook } from '@/hooks/slugRedirect'
import { getCountries } from '@/lib/countries'
import { validateYoutubeUrl } from '@/lib/youtube'

const D = '案例详情'
const CASE_MODULE_KEYS = {
  heading: ['back'],
  overview: ['overviewTitle', 'customer', 'country', 'configuration', 'capacity', 'deliveryDate'],
  requirements: ['requirements'],
  solution: ['solution'],
  delivery: ['delivery'],
  photos: ['photos'],
  video: ['video'],
  equipment: ['linesUsed', 'linesButton'],
  actions: ['primaryButton', 'secondaryButton'],
} as const satisfies Record<string, readonly (keyof typeof UI_CASE_DETAIL)[]>
const CASE_STYLED_KEYS = Object.keys(UI_CASE_DETAIL)
const caseTitles = (module: keyof typeof CASE_MODULE_KEYS) =>
  moduleTitleFields(module, 'caseDetail', UI_CASE_DETAIL, CASE_MODULE_KEYS[module], CASE_STYLED_KEYS)

type OverviewKey = typeof CASE_MODULE_KEYS.overview[number]
const overviewLabel = (key: OverviewKey, label: string) =>
  moduleTitleFields(`overview_${key}`, 'caseDetail', UI_CASE_DETAIL, [key], CASE_STYLED_KEYS, label)

function overviewRow(key: Exclude<OverviewKey, 'overviewTitle'>, value: Field & { name: string }, label: string): Field {
  return {
    type: 'row',
    admin: { className: 'jk-case-overview-pair' },
    fields: [overviewLabel(key, label + '标题'), value, textStyleField(value.name, label)],
  }
}

const sectionTexts = overrideGroup('sectionTexts', '本案例的标签和按钮', UI_CASE_DETAIL, '', `本案例的${D}页`, CASE_STYLED_KEYS)
const placedTitles = new Set<string>(Object.values(CASE_MODULE_KEYS).flat())
const isPlaced = (field: Field) => 'name' in field && placedTitles.has(field.name.replace(/Style$/, ''))

// 关于我们的图片、产品列表图都可以设“跳到某个案例”，案例撤下或改名时这两页也要刷新
const refresh: CollectionAfterChangeHook = ({ doc, previousDoc, req }) => {
  if (doc?._status === 'published' || previousDoc?._status === 'published') {
    revalidate(req, [PATHS.home, PATHS.about, PATHS.productList, PATHS.caseList, PATHS.casePages, PATHS.caseDetails, PATHS.productDetails, PATHS.sitemap])
  }
  return doc
}

const refreshAfterDelete: CollectionAfterDeleteHook = ({ doc, req }) => {
  revalidate(req, [PATHS.home, PATHS.about, PATHS.productList, PATHS.caseList, PATHS.casePages, PATHS.caseDetails, PATHS.productDetails, PATHS.sitemap])
  return doc
}

export const Cases: CollectionConfig = {
  slug: 'cases',
  labels: { singular: '案例', plural: '案例管理' },
  orderable: true,
  admin: {
    group: '案例管理',
    useAsTitle: 'title',
    defaultColumns: ['title', 'country', 'showOnHome', '_status', 'updatedAt'],
    listSearchableFields: ['title', 'slug', 'customerName'],
    description: '列表里拖动可调整案例顺序，前台案例列表和首页客户案例按这个顺序显示',
  },
  access: {
    read: isLoggedIn,
    create: recordCreateDeleteAccess(),
    update: recordEditAccess('cases'),
    delete: recordCreateDeleteAccess(),
    readVersions: isLoggedIn,
  },
  versions: {
    drafts: { autosave: false, schedulePublish: false },
    maxPerDoc: 50,
  },
  hooks: {
    // Present older hero-only cases through the same cover control, without a migration.
    afterRead: [({ doc }) => {
      if (doc.coverImage != null || doc.heroImage == null) return doc
      return {
        ...doc,
        coverImage: doc.heroImage,
        coverImageRatio: doc.heroImageRatio,
        coverImageRatioCustom: doc.heroImageRatioCustom,
        coverImageFit: doc.heroImageFit,
      }
    }],
    beforeChange: [
      ({ data, originalDoc, req }) => {
        // Explicit removal must not bring back a hidden legacy image on the next read.
        if (data.coverImage === null && originalDoc?.heroImage != null) data.heroImage = null
        // A list tab can predate a new draft or another editor's toggle.
        const expected = req.headers.get('x-jk-case-home')
        if (expected && expected !== originalDoc?._status + ':' + Number(Boolean(originalDoc?.showOnHome))) {
          throw new APIError('案例状态已变更，请刷新后重试。', 409, undefined, true)
        }
        return data
      },
      rejectChineseOnPublish,
      rememberPublishedSlug,
    ],
    afterChange: [slugRedirectHook('/case-studies'), refresh],
    afterDelete: [refreshAfterDelete],
  },
  fields: reuseTypographyFields('cases', [
    {
      type: 'ui',
      name: 'caseModuleOrder',
      admin: { components: { Field: '@/admin/components/CaseOrder#CaseOrder' } },
    },
    {
      type: 'collapsible',
      label: '页头与主图',
      admin: { className: 'jk-case-heading', },
      fields: [
        { name: 'title', type: 'text', label: '案例标题', required: true, admin: { description: at(`${D}主标题、案例列表、首页精选案例`) } },
        textStyleField('title', '案例标题'),
        caseTitles('heading'),
        { ...imageField({ name: 'heroImage', label: '旧版详情页主图', location: D }), admin: { hidden: true } },
        imageField({ name: 'coverImage', label: '案例主图与封面', location: '案例详情页主图、案例列表卡片、首页精选案例' }),
        { name: 'coverCaption', type: 'textarea', label: '主图说明', admin: { description: '显示在案例详情页主图下方及案例卡片中。留空时依次使用同图现场说明或媒体库图片说明。' } },
        textStyleField('coverCaption', '主图说明'),
        { name: 'summary', type: 'textarea', label: '项目简介', admin: { description: at('案例详情页主图说明下方、案例列表、首页及产品详情页案例卡片', '建议 160 个字符以内') } },
        textStyleField('summary', '项目简介'),
      ],
    },
    {
      type: 'collapsible',
      label: '项目概况',
      admin: { className: 'jk-case-overview', initCollapsed: true, },
      fields: [
        overviewLabel('overviewTitle', '项目概况标题'),
        overviewRow('customer', {
          name: 'customerName', type: 'text', label: '客户名称', admin: { description: at(`${D} › 项目概况 › Customer`) },
        }, '客户名称'),
        { name: 'showCustomerName', type: 'checkbox', label: '在前台显示客户名称', defaultValue: false, admin: { description: '按客户允许公开的范围勾选' } },
        overviewRow('country', {
          name: 'country', type: 'select', label: '国家 / 地区',
          options: getCountries().map((c) => ({ label: c.name, value: c.code })),
          admin: { description: at('案例卡片和项目概况') },
        }, '国家 / 地区'),
        overviewRow('configuration', {
          name: 'equipmentConfiguration', type: 'textarea', label: '设备配置', admin: { description: at(`${D} › 项目概况 › Equipment Configuration`) },
        }, '设备配置'),
        overviewRow('capacity', {
          name: 'capacity', type: 'text', label: '产能（kg/h）', admin: { description: at(`${D} › 项目概况 › Capacity`, '只填数字或范围，如 300 或 300–500') },
        }, '产能'),
        overviewRow('deliveryDate', {
          name: 'deliveryDate', type: 'date', label: '交付日期',
          admin: { date: { pickerAppearance: 'monthOnly', displayFormat: 'yyyy-MM' }, description: at(`${D} › 项目概况 › Delivery Date`, '前台显示为 “March 2025”') },
        }, '交付日期'),
      ],
    },
    {
      type: 'collapsible',
      label: '客户需求',
      admin: { hidden: true },
      fields: [
        caseTitles('requirements'),
        { name: 'customerRequirements', type: 'richText', label: '客户需求', admin: { description: at(`${D} › Customer Requirements`) } },
        textStyleField('customerRequirements', '客户需求正文'),
      ],
    },
    {
      type: 'collapsible',
      label: '设备方案',
      admin: { hidden: true },
      fields: [
        caseTitles('solution'),
        { name: 'solution', type: 'richText', label: '设备方案', admin: { description: at(`${D} › Equipment Solution`) } },
        textStyleField('solution', '设备方案正文'),
      ],
    },
    {
      type: 'collapsible',
      label: '交付与运行',
      admin: { hidden: true },
      fields: [
        caseTitles('delivery'),
        { name: 'deliveryOperation', type: 'richText', label: '交付与运行', admin: { description: at(`${D} › Delivery & Operation`) } },
        textStyleField('deliveryOperation', '交付与运行正文'),
      ],
    },
    {
      type: 'collapsible',
      label: '现场图片',
      admin: { className: 'jk-case-photos', initCollapsed: true, },
      fields: [
        caseTitles('photos'),
        photoGalleryField(`${D} › 现场图片 / 首页精选案例`, { captionsRequired: true }),
        {
          type: 'row',
          fields: [
            {
              name: 'gallery',
              type: 'upload',
              relationTo: 'media',
              hasMany: true,
              label: '原有现场图片',
              filterOptions: { mimeType: { contains: 'image' } },
              admin: { width: '50%', description: at(`${D} › Project Photos`, '旧图继续显示在「图片与说明」之后。两处选了同一张图时，使用「图片与说明」里的设置。建议 1200×900 px，旧图说明取媒体库。') },
            },
            ...ratioFitFields('gallery', `${D} › Project Photos`),
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: '案例视频',
      admin: { className: 'jk-case-video', initCollapsed: true, },
      fields: [
        caseTitles('video'),
        { name: 'videoUrl', type: 'text', label: '案例视频链接（YouTube）', validate: validateYoutubeUrl, admin: { description: '填入可嵌入的 YouTube 链接后，首页客户案例可以点击原位播放，案例详情也会显示视频。未填链接时，首页显示案例封面。', components: { afterInput: ['@/admin/components/YouTubePreview#YouTubePreview'] } } },
        imageField({ name: 'videoCover', label: '视频封面图片（选填）', location: '首页精选案例、案例视频', hint: '首页视频固定按 16:9 展示；不上传时首页使用 YouTube 缩略图' }),
      ],
    },
    {
      type: 'collapsible',
      label: '使用的生产线',
      admin: { className: 'jk-case-equipment', initCollapsed: true, },
      fields: [
        caseTitles('equipment'),
        {
          name: 'products',
          type: 'relationship',
          relationTo: 'products',
          hasMany: true,
          label: '使用的生产线',
          admin: { description: at('案例卡片的 Equipment、案例详情的 Production Lines Used') },
        },
      ],
    },
    {
      type: 'collapsible',
      label: '底部按钮',
      admin: { className: 'jk-case-actions', },
      fields: [caseTitles('actions')],
    },
    {
      type: 'collapsible',
      label: '仅首页展示设置',
      admin: { className: 'jk-case-home', initCollapsed: true, },
      fields: [
        {
          name: 'showOnHome',
          type: 'checkbox',
          label: '展示到首页',
          defaultValue: false,
          admin: {
            components: { Cell: '@/admin/components/CaseHomeCell#CaseHomeCell' },
            description: '发布后同步到首页「客户案例」。取消勾选并发布后，案例仍保留在案例列表。',
          },
        },
        homeMedia('homeAsset', '首页案例封面与视频', '16:9 封面及 1920×1080 视频', true, '案例原视频、封面或相册首图'),
      ],
    },
    slugField('title', '网址 /case-studies/{网址短名}/'),
    {
      ...sectionTexts,
      admin: { ...sectionTexts.admin, hidden: sectionTexts.fields.every(isPlaced) },
      fields: sectionTexts.fields.map((field) => isPlaced(field) ? ({ ...field, admin: { ...field.admin, hidden: true } } as Field) : field),
    },
    seoGroup('本案例'),
  ]),
}
