import { prepareAssignment, preserveLegacyGroup, saveAssignment } from '@/hooks/productAssignment'
import { reuseTypographyFields } from '@/lib/editorTypographyStorage'
// 产品（生产线）：一条生产线一条记录，共用同一个详情模板（技术方案 3.4）
import { homeMedia, homeText } from '@/fields/homeMedia'
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, CollectionConfig, Field, GroupField } from 'payload'

import { isLoggedIn, recordCreateDeleteAccess, recordEditAccess } from '@/access'
import { moduleTitleFields, overrideGroup } from '@/content/overrideFields'
import { UI_PRODUCT } from '@/content/texts'
import { at, hideField, imageField, linkField, sectionsField, seoGroup, slugField, textStyleField, titleRowLabel, visibleField } from '@/fields'
import { productListCardFields } from '@/fields/productListCard'
import { rejectChineseOnPublish } from '@/hooks/publishChecks'
import { PATHS, revalidate } from '@/hooks/revalidate'
import { rememberPublishedSlug, slugRedirectHook } from '@/hooks/slugRedirect'
import { productSections, sectionOptions } from '@/lib/productSections'
import { PRODUCT_SECTION_DEFAULT_BACKGROUND, PRODUCT_SECTIONS, LINE_SECTIONS } from '@/lib/constants'
import { machineOnHome, PRODUCT_CATEGORIES, productCategory } from '@/lib/productCategories'
import { defaultSpecTable, normalizeSpecTable, validateSpecTable } from '@/lib/specTable'
import { validateYoutubeUrl } from '@/lib/youtube'

const D = '产品详情'
const order = sectionsField(PRODUCT_SECTIONS, D, PRODUCT_SECTION_DEFAULT_BACKGROUND, { removable: true })
order.defaultValue = productSections([], 'production-lines')
for (const row of order.fields) {
  if (row.type !== 'row') continue
  for (const field of row.fields) {
    if (field.type === 'select' && field.name === 'module') {
      field.admin = { ...field.admin, components: { Field: '@/admin/views/LinesEditor#ProductModuleSelect' } }
      field.filterOptions = ({ data }) => sectionOptions(data.category).map(({ label, value }) => ({
        label: label.replace(/^\d+ /, ''), value,
      }))
    }
  }
}

// 横幅小标题、报价入口、视频标题、询盘区已有独立字段，覆盖组里不再重复
const OWN_FIELDS = ['heroKicker', 'proposalTitle', 'proposalButton', 'videoTitle', 'inquiryTitle', 'inquiryIntro']
const PRODUCT_OVERRIDES = Object.fromEntries(Object.entries(UI_PRODUCT).filter(([key]) => !OWN_FIELDS.includes(key)))

// 第 15 点：模块文案覆盖的输入框分别放到对应模块分组的最上面（数据仍存 sectionTexts，前台不用改）
type ProductTextKey = keyof typeof UI_PRODUCT
const MODULE_TITLE_KEYS = {
  hero: ['heroButton'],
  applications: ['applicationsTitle', 'applicationsSubtitle', 'applicationsAria'],
  intro: ['introKicker', 'introTitle'],
  features: ['featuresTitle'],
  process: ['processTitle'],
  specs: ['specsTitle', 'specsModel', 'specsSwipe', 'specsEmpty'],
  audience: ['audienceTitle', 'supportTitle'],
  faq: ['faqTitle'],
  advantages: ['advantagesTitle', 'advantagesSubtitle'],
  steps: ['stepsKicker', 'stepsTitle', 'stepsSubtitle', 'stepsAria', 'stepAria'],
  related: ['relatedTitle', 'relatedSubtitle', 'relatedButton'],
  cases: ['casesTitle', 'casesSubtitle', 'casesButton'],
  inquiry: ['inquiryKicker'],
  brochure: ['brochureButton', 'brochureMeta'],
} as const satisfies Record<string, readonly ProductTextKey[]>

// 新增文案键却忘了放进 MODULE_TITLE_KEYS 时：tests/logic.test.ts 会失败提醒；
// 万一漏到线上，这些键留在下面的覆盖组里照常显示（不会没地方改，也不会让整站启动失败）
const placedKeys = new Set<string>(Object.values(MODULE_TITLE_KEYS).flat())
export const UNPLACED_PRODUCT_TEXT_KEYS = Object.keys(PRODUCT_OVERRIDES).filter((key) => !placedKeys.has(key))

// 只隐藏已放进模块分组的字段（含它们的文字样式）；全部放好时整组隐藏
const hiddenGroup = (group: GroupField): GroupField => {
  const isPlaced = (name: string) => placedKeys.has(name.replace(/Style$/, ''))
  const allPlaced = group.fields.every((field) => 'name' in field && isPlaced(field.name))
  return {
    ...group,
    label: allPlaced ? group.label : '其他文字（还没放进对应模块的标题和按钮）',
    admin: { ...group.admin, hidden: allPlaced },
    fields: group.fields.map((field) => ('name' in field && isPlaced(field.name) ? ({ ...field, admin: { ...field.admin, hidden: true } } as Field) : field)),
  }
}

// 可见模板文案都能设样式；只供读屏器使用的名称不加排版控件。
const STYLED_PRODUCT_KEYS = Object.keys(PRODUCT_OVERRIDES).filter((key) => !key.endsWith('Aria'))

const moduleTitles = (module: keyof typeof MODULE_TITLE_KEYS) =>
  moduleTitleFields(module, 'product', UI_PRODUCT, MODULE_TITLE_KEYS[module], STYLED_PRODUCT_KEYS)

// 案例列表的卡片也显示所用生产线的名称，产品改名或下架时一起刷新
const refresh: CollectionAfterChangeHook = ({ doc, previousDoc, req }) => {
  if (doc?._status === 'published' || previousDoc?._status === 'published') {
    revalidate(req, [
      PATHS.everything,
      PATHS.sitemap,
    ])
  }
  return doc
}

const refreshAfterDelete: CollectionAfterDeleteHook = ({ doc, req }) => {
  revalidate(req, [PATHS.everything, PATHS.sitemap])
  return doc
}

export const Products: CollectionConfig = {
  slug: 'products',
  labels: { singular: '产品', plural: '产品管理' },
  orderable: true,
  admin: {
    group: '产品管理',
    components: {
      beforeList: ['@/admin/views/LinesEditor#LineCategories'],
      beforeListTable: ['@/admin/components/ProductCategoryTabs#ProductCategoryTabs'],
      views: { edit: { livePreview: { Component: '@/admin/components/FittedLivePreview#FittedLivePreview' } } },
    },
    useAsTitle: 'name',
    defaultColumns: ['name', 'nameZh', 'category', 'productCode', '_status', 'updatedAt'],
    listSearchableFields: ['name', 'nameZh', 'productCode', 'slug'],
    description: '列表里拖动可调整产品顺序，前台产品列表按这个顺序显示',
  },
  access: {
    read: isLoggedIn,
    create: recordCreateDeleteAccess(),
    update: recordEditAccess('products'),
    delete: recordCreateDeleteAccess(),
    readVersions: isLoggedIn,
  },
  versions: {
    drafts: { autosave: false, schedulePublish: false },
    maxPerDoc: 50,
  },
  hooks: {
    afterRead: [({ doc }) => {
      if ('sections' in doc && 'category' in doc) doc.sections = productSections(doc.sections, doc.category)
      return doc
    }],
    beforeValidate: [({ data, originalDoc }) => {
      if (data?.sections?.length) data.sections = productSections(data.sections, data.category ?? originalDoc?.category)
      return data
    }, prepareAssignment],
    beforeChange: [
      ({ data }) => {
        if (data && 'specTable' in data) data.specTable = normalizeSpecTable(data.specTable)
        return data
      },
      rejectChineseOnPublish,
      rememberPublishedSlug,
      preserveLegacyGroup,
    ],
    afterChange: [slugRedirectHook('/products'), saveAssignment, refresh],
    afterDelete: [refreshAfterDelete],
  },
  fields: reuseTypographyFields('products', [
    {
      type: 'collapsible',
      label: '记录与列表设置',
      admin: { className: 'jk-product-after-modules', initCollapsed: true },
      fields: [
        {
          name: 'nameZh',
          type: 'text',
          label: '中文名称',
          custom: { allowChinese: true },
          admin: { description: at('不在前台显示', '只在后台显示，方便识别') },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'productCode',
              type: 'text',
              label: '产品编号',
              admin: { width: '50%', description: at('不在页面上显示，写进产品结构化数据（sku）', '询盘会自动带入产品名称和编号') },
            },
            {
              name: 'category',
              type: 'select',
              label: '产品归属',
              defaultValue: 'production-lines',
              options: PRODUCT_CATEGORIES.map(({ value, adminLabel: label }) => ({ value, label })),
              admin: { width: '50%', components: {
                Field: '@/admin/views/LinesEditor#ProductAssignment',
                Cell: '@/admin/views/LinesEditor#AssignmentCell',
              } },
            },
          ],
        },
        {
          name: 'showOnHome',
          type: 'checkbox',
          label: '展示到首页',
          defaultValue: true,
          admin: {
            condition: (data) => productCategory(data.category).value === 'production-lines',
            description: '勾选后已发布的核心生产线及相关应用可在首页显示。图片请在「首页产品卡片」维护。',
          },
        },
        imageField({ name: 'listImage', label: '相关推荐配图', location: '产品详情页的相关推荐', hint: '生产线建议 1920×800 px；单机设备建议 1200×1000 px、白底或透明底，主体居中并留少量边距。' }),
        { ...linkField({ name: 'listLink', location: '旧版首页' }), admin: { hidden: true } },
        {
          name: 'listSummary',
          type: 'textarea',
          label: '相关推荐简介',
          admin: { description: at('产品详情页的相关推荐', '建议 160 个字符以内') },
        },
        textStyleField('listSummary', '首页和相关推荐简介'),
      ],
    },
    {
      name: 'standaloneCard',
      type: 'group',
      label: '产品列表卡片',
      admin: { hidden: true },
      fields: productListCardFields(),
    },
    { name: 'homeCard', type: 'group', label: '首页产品卡片', admin: { description: '首页按产品网址自动链接详情页。简介建议 1–2 句，写明用途及加工对象。配图留空用示意图。' }, fields: [
      {
        name: 'featuredMachine',
        type: 'checkbox',
        label: '展示到首页「关联设备」',
        admin: {
          condition: data => productCategory(data.category).value === 'standalone-machine',
          description: '勾选后发布即可在首页展示。取消勾选并发布，只从首页移除。',
        },
        hooks: { afterRead: [({ data, value }) => machineOnHome(data?.slug, value)] },
      },
      homeText('title', '英文标题'),
      textStyleField('title', '英文标题'),
      homeMedia('asset', '首页卡片配图', '1200×900，4:3，设备主体居中'),
      homeText('summary', '简介和主要用途', undefined, true),
      textStyleField('summary', '简介和主要用途'),
      homeText('process', '核心工艺或功能'),
      textStyleField('process', '核心工艺或功能'),
      homeText('application', '加工对象与适用场景'),
      textStyleField('application', '加工对象与适用场景'),
    ] },
    { name: 'productEditorOrder', type: 'ui', admin: { components: { Field: '@/admin/components/ProductEditorOrder#ProductEditorOrder' } } },
    order,
    ...LINE_SECTIONS.filter(({ value }) => value === 'materials' || value === 'equipment').map(({ label, value }) => ({
      type: 'collapsible' as const, label,
      admin: { className: 'jk-product-module-' + value, initCollapsed: true },
      fields: [{ type: 'ui' as const, name: value + 'Editor', admin: { components: {
        Field: { path: '@/admin/views/LinesEditor#ProductCards', clientProps: { kind: value } },
      } } }],
    })),
    {
      type: 'collapsible',
      label: '横幅与简介',
      admin: { className: 'jk-product-module-hero', initCollapsed: false },
      fields: [
        {
          name: 'name',
          type: 'text',
          label: '英文名称',
          required: true,
          admin: { description: at('详情页横幅标题、首页生产线、产品列表、相关生产线') },
        },
        textStyleField('name', '英文名称'),
        {
          type: 'row',
          fields: [
            { name: 'heroKicker', type: 'text', label: '小标题', admin: { width: '75%', description: at(`${D} › 横幅 › 小标题`), placeholder: UI_PRODUCT.heroKicker[1] } },
            hideField('heroKicker', '小标题'),
          ],
        },
        textStyleField('heroKicker', '小标题'),
        { name: 'heroSummary', type: 'textarea', label: '简介', admin: { description: at(`${D} › 横幅 › 简介`) } },
        textStyleField('heroSummary', '横幅简介'),
        { name: 'companionLabel', type: 'ui', admin: { components: { Field: '@/admin/components/ProductCompanion#ProductCompanion' } } },
        moduleTitles('hero'),
        imageField({ name: 'heroImage', label: '横幅图', location: `${D} › 横幅`, hint: '建议 1920×800 px 的生产线或设备场景横图。详情页两侧留边，默认按原图比例完整显示。' }),
        moduleTitles('brochure'),
        imageField({
          name: 'brochure',
          label: '产品手册 PDF',
          location: `${D} › 页面顶部横幅里“Get a Quote”旁的 Download Brochure 按钮`,
          hint: '上传了 PDF 才显示；打开实时预览后点“在前台定位”可直接滚到这个按钮',
          documents: true,
        }),
        {
          name: 'brochureInSpecs',
          type: 'checkbox',
          label: '参数表下方也显示下载入口',
          defaultValue: true,
          admin: { description: at(`${D} › Technical Specifications 下方`, '客户看完参数顺手就能下载；没上传 PDF 时不显示') },
        },
      ],
    },
    {
      type: 'collapsible',
      label: '可生产成品',
      admin: { className: 'jk-product-module-applications', initCollapsed: true },
      fields: [
        moduleTitles('applications'),
        {
          name: 'applications',
          type: 'array',
          label: '成品列表',
          labels: { singular: '成品', plural: '成品' },
          admin: { description: at(`${D} › 可生产成品`, '成品图 1:1；可见成品的名称也会显示在单机设备列表卡片上'), components: { RowLabel: titleRowLabel('name') } },
          fields: [
            imageField({ name: 'image', label: '成品图', location: `${D} › 可生产成品 › 成品图`, hint: '建议 900×900 px，主体靠中间。' }),
            { name: 'name', type: 'text', label: '成品名称', required: true, admin: { width: '50%' } },
            textStyleField('name', '成品名称'),
            visibleField(),
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: '图文介绍',
      admin: { className: 'jk-product-module-introduction', initCollapsed: true },
      fields: [
        moduleTitles('intro'),
        { name: 'introduction', type: 'richText', label: '产品介绍正文', admin: { description: at(`${D} › Product Introduction`) } },
        textStyleField('introduction', '产品介绍正文'),
        imageField({ name: 'overviewImage', label: '全景图', location: `${D} › Product Introduction › 全景图`, hint: '可点击放大' }),
      ],
    },
    {
      type: 'collapsible',
      label: '设备特点与报价入口',
      admin: { className: 'jk-product-module-features', initCollapsed: true },
      fields: [
        moduleTitles('features'),
        { name: 'features', type: 'richText', label: '设备特点', admin: { description: at(`${D} › Equipment Features`) } },
        textStyleField('features', '设备特点'),
        {
          type: 'row',
          fields: [
            { name: 'proposalTitle', type: 'text', label: '报价入口标题', admin: { width: '75%', description: at(`${D} › 报价入口 › 标题`), placeholder: UI_PRODUCT.proposalTitle[1] } },
            hideField('proposalTitle', '报价入口标题'),
          ],
        },
        textStyleField('proposalTitle', '报价入口标题'),
        { name: 'proposalText', type: 'textarea', label: '报价入口说明', admin: { description: at(`${D} › 报价入口 › 说明`) } },
        textStyleField('proposalText', '报价入口说明'),
        {
          type: 'row',
          fields: [
            { name: 'proposalButtonText', type: 'text', label: '报价按钮文字', admin: { width: '75%', description: at(`${D} › 报价入口 › 按钮`, '点击后滚动到页底询盘表单'), placeholder: UI_PRODUCT.proposalButton[1] } },
            hideField('proposalButtonText', '报价按钮'),
          ],
        },
        textStyleField('proposalButtonText', '报价按钮', { opacity: false }),
      ],
    },
    {
      type: 'collapsible',
      label: '工艺流程',
      admin: { className: 'jk-product-module-process', initCollapsed: true },
      fields: [
        moduleTitles('process'),
        { name: 'processText', type: 'richText', label: '工艺流程说明', admin: { description: at(`${D} › Production Process`) } },
        textStyleField('processText', '工艺流程说明'),
        imageField({ name: 'flowImage', label: '流程图', location: `${D} › Production Process › 流程图`, hint: '默认保持原图比例，可点击放大' }),
      ],
    },
    {
      type: 'collapsible',
      label: '参数表',
      admin: { className: 'jk-product-module-specs', initCollapsed: true },
      fields: [
        moduleTitles('specs'),
        {
          name: 'specTable',
          type: 'json',
          label: '参数表',
          defaultValue: defaultSpecTable(),
          validate: (value: unknown) => validateSpecTable(value),
          admin: {
            description: at(`${D} › Technical Specifications`, '每个型号一列；勾选“公开”的行才在前台显示；列表卡片未单独填写参数时展示前 3 项已填数值的公开参数；单位写在参数名里，如 Capacity (kg/h)'),
            components: { Field: '@/admin/components/SpecTableField#SpecTableField' },
          },
        },
        textStyleField('specTable', '表格型号、参数名和数值'),
      ],
    },
    {
      type: 'collapsible',
      label: '适用客户与项目支持',
      admin: { className: 'jk-product-module-audience', initCollapsed: true },
      fields: [
        moduleTitles('audience'),
        { name: 'audience', type: 'richText', label: '适用客户', admin: { description: at(`${D} › Who This Line Is For`) } },
        textStyleField('audience', '适用客户'),
        { name: 'projectSupport', type: 'richText', label: '项目支持', admin: { description: at(`${D} › Project Support`, '安装、培训、保修、备件说明') } },
        textStyleField('projectSupport', '项目支持'),
        imageField({ name: 'detailImage', label: '细节或交付现场图', location: `${D} › 适用客户与项目支持下方` }),
      ],
    },
    {
      type: 'collapsible',
      label: 'FAQ',
      admin: { className: 'jk-product-module-faqs', initCollapsed: true },
      fields: [
        moduleTitles('faq'),
        {
          name: 'faqs',
          type: 'array',
          label: '常见问题',
          labels: { singular: '问题', plural: '问题' },
          admin: { description: at(`${D} › Frequently Asked Questions`), components: { RowLabel: titleRowLabel('question') } },
          fields: [
            { name: 'question', type: 'text', label: '问题', required: true },
            { name: 'answer', type: 'textarea', label: '答案', required: true },
            textStyleField('question', '问题'),
            textStyleField('answer', '答案'),
            visibleField(),
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: '运行视频',
      admin: { className: 'jk-product-module-video', initCollapsed: true },
      fields: [
        {
          type: 'row',
          fields: [{ name: 'videoTitle', type: 'text', label: '视频标题', admin: { width: '75%', description: at(`${D} › 视频标题`), placeholder: UI_PRODUCT.videoTitle[1] } }, hideField('videoTitle', '视频标题')],
        },
        textStyleField('videoTitle', '视频标题'),
        { name: 'videoUrl', type: 'text', label: 'YouTube 视频链接', validate: validateYoutubeUrl, admin: { description: at(`${D} › Production Line Video`), components: { afterInput: ['@/admin/components/YouTubePreview#YouTubePreview'] } } },
        imageField({ name: 'videoCover', label: '视频封面图片（选填）', location: `${D} › 视频封面`, hint: '只能放图片，16:9；不填时用 YouTube 缩略图' }),
      ],
    },
    {
      type: 'collapsible',
      label: '设备优势',
      admin: { className: 'jk-product-module-advantages', initCollapsed: true },
      fields: [
        moduleTitles('advantages'),
        {
          name: 'advantages',
          type: 'array',
          label: '设备优势',
          labels: { singular: '优势', plural: '优势' },
          admin: { description: at(`${D} › Equipment Advantages`, '编号 01、02… 按显示顺序自动生成'), components: { RowLabel: titleRowLabel('title') } },
          fields: [
            { name: 'title', type: 'text', label: '优势标题', required: true },
            { name: 'description', type: 'textarea', label: '说明' },
            textStyleField('title', '优势标题'),
            textStyleField('description', '说明'),
            visibleField(),
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: '工艺步骤切换',
      admin: { className: 'jk-product-module-processSteps', initCollapsed: true },
      fields: [
        moduleTitles('steps'),
        {
          name: 'processSteps',
          type: 'array',
          label: '工艺步骤',
          labels: { singular: '步骤', plural: '步骤' },
          admin: { description: at(`${D} › Step-by-Step Process`, '步骤名称和数量按实际设备设置'), components: { RowLabel: titleRowLabel('title') } },
          fields: [
            { name: 'title', type: 'text', label: '步骤名称', required: true },
            textStyleField('title', '步骤名称'),
            imageField({ name: 'image', label: '对应设备图', location: `${D} › Step-by-Step Process › 设备图` }),
            { name: 'description', type: 'textarea', label: '说明' },
            textStyleField('description', '步骤说明'),
            visibleField(),
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: '相关生产线',
      admin: { className: 'jk-product-module-relatedProducts', initCollapsed: true },
      fields: [
        moduleTitles('related'),
        {
          name: 'relatedProducts',
          type: 'relationship',
          relationTo: 'products',
          hasMany: true,
          label: '相关生产线',
          filterOptions: ({ id, data }) => ({ ...(id ? { id: { not_equals: id } } : {}), ...(productCategory(data?.category).value === 'production-lines' ? { or: [{ category: { equals: 'production-lines' } }, { category: { exists: false } }] } : {}) }),
          admin: { description: at(`${D} › Related Production Lines`, '选中顺序即显示顺序') },
        },
      ],
    },
    {
      type: 'collapsible',
      label: '客户案例',
      admin: { className: 'jk-product-module-relatedCases', initCollapsed: true },
      fields: [
        moduleTitles('cases'),
        {
          name: 'relatedCases',
          type: 'relationship',
          relationTo: 'cases',
          hasMany: true,
          label: '客户案例',
          admin: { description: at(`${D} › Customer Stories & Project Cases`) },
        },
      ],
    },
    {
      type: 'collapsible',
      label: '询盘表单',
      admin: { className: 'jk-product-module-inquiry', initCollapsed: true },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'formTitle', type: 'text', label: '表单标题', admin: { width: '75%', description: at(`${D} › 询盘区 › 标题`), placeholder: UI_PRODUCT.inquiryTitle[1] } },
            hideField('formTitle', '表单标题'),
          ],
        },
        textStyleField('formTitle', '表单标题'),
        moduleTitles('inquiry'),
        {
          type: 'row',
          fields: [
            { name: 'formIntro', type: 'textarea', label: '表单说明', admin: { width: '75%', description: at(`${D} › 询盘区 › 说明`), placeholder: UI_PRODUCT.inquiryIntro[1] } },
            hideField('formIntro', '表单说明'),
          ],
        },
        textStyleField('formIntro', '表单说明'),
        imageField({ name: 'contactImage', label: '联系区域图片', location: `${D} › 询盘区左侧` }),
      ],
    },
    // 输入框已放到各模块分组里（moduleTitles），这里只保留数据，后台不再单独显示
    hiddenGroup(overrideGroup('sectionTexts', '本产品的模块标题和按钮', PRODUCT_OVERRIDES, '', `本产品的${D}页`, STYLED_PRODUCT_KEYS)),
    slugField('name', '网址 /products/{网址短名}/'),
    seoGroup('本产品', 'jk-product-after-modules'),
  ]),
}
