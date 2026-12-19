import { reuseTypographyFields } from '@/lib/editorTypographyStorage'
// 首页配置（技术方案 3.3），模块默认顺序按需求书第二部分
import type { Field } from 'payload'

import { HOME_COMPANY_FIGURES, HOME_FACTORY, HOME_GUIDES, HOME_INQUIRY, HOME_MACHINES, HOME_MEDIA, HOME_SEO, HOME_SERVICES } from '@/content/homepage'
import { homeMedia, homeText } from '@/fields/homeMedia'
import { textFields } from '@/content/defineTexts'
import {
  HOME_INQUIRY_TEXTS,
  HOME_ABOUT_TEXTS,
  HOME_CASES_TEXTS,
  HOME_FACTORY_TEXTS,
  HOME_LINES_TEXTS,
  HOME_SERVICES_TEXTS,
  HOME_STATS_TEXTS,
} from '@/content/texts'
import { at, hideField, imageField, linkField, photoGalleryField, ratioFitFields, sectionsField, seoGroup, textStyleField, titleRowLabel } from '@/fields'
import { PATHS } from '@/hooks/revalidate'
import { HOME_SECTION_DEFAULT_BACKGROUND, HOME_SECTIONS, SERVICE_ICONS } from '@/lib/constants'

import { editableGlobal } from './helpers'

const H = '首页'
const homeSections = sectionsField(HOME_SECTIONS, H, HOME_SECTION_DEFAULT_BACKGROUND, { imageModules: true })

// Old documents predate the last three modules. Add missing defaults on read only,
// so removing a required row in the editor still triggers the normal validation.
type LayoutRow = { module?: string; visible?: boolean; device?: string; background?: string; columns?: string | null; mobileColumns?: string | null }
function activeSections({ value }: { value?: LayoutRow[] | null }) {
  const rows = value?.filter(row => row.module !== 'services') ?? []
  const legacy = !rows.some(row => row.module === 'standalone')
  for (const { value: module } of HOME_SECTIONS) {
    if (!rows.some(row => row.module === module)) {
      rows.push({ module, visible: true, device: 'all', background: HOME_SECTION_DEFAULT_BACKGROUND[module] })
    }
  }
  return rows.map(row => {
    if (row.module !== 'productLines' && row.module !== 'standalone') return row
    const columns = row.module === 'standalone' ? '4' : '3'
    return { ...row, columns: row.columns || columns, mobileColumns: legacy ? '1' : row.mobileColumns || '1' }
  })
}

// Unnamed wrappers keep the saved field paths and live preview bindings intact.
function collapsibleEditor(field: Field): Field {
  if (field.type === 'group' && !field.admin?.condition && typeof field.label === 'string') {
    return { type: 'collapsible', label: field.label, fields: [{ ...field, label: false }] }
  }
  return field
}

function homeEditors(fields: Field[]): Field[] {
  return fields.map(collapsibleEditor)
}

// New style controls use the existing nameStyle convention without moving a stored text field.
function styledHomeText(
  name: string,
  label: string,
  placeholder: string,
  location: string,
  { multiline = false, opacity = true } = {},
): Field[] {
  const field = { name, label, admin: { placeholder, description: at(`${location} › ${label}`, '填写英文。留空使用示例中的默认文案。') } }
  return [
    multiline ? { ...field, type: 'textarea' } : { ...field, type: 'text' },
    textStyleField(name, label, { opacity }),
  ]
}

export const HomePage = editableGlobal({
  slug: 'home-page',
  label: '首页',
  group: '页面管理',
  editViews: { livePreview: { Component: '@/admin/components/FittedLivePreview#FittedLivePreview' } },
  refresh: [PATHS.home],
  fields: reuseTypographyFields('home-page', homeEditors([
    {
      ...homeSections,
      defaultValue: () => activeSections({}),
      hooks: { afterRead: [activeSections] },
      admin: { ...homeSections.admin, description: '拖动调整首页顺序，取消显示可隐藏模块。展开「核心生产线」或「关联设备」可分别设置电脑和手机每行数量。公司数据通栏中的数字随公司简介显示。' },
    },
    { name: 'showTopBar', type: 'checkbox', label: '首页显示顶部联系方式细条', defaultValue: false, admin: { description: 'V4 样稿默认隐藏首页顶部细条；右侧联系浮窗仍按原设置显示。' } },
    {
      name: 'banners',
      type: 'group',
      label: 'Banner 轮播',
      admin: { description: at(`${H} › Banner`, '按顺序播放已启用的 Banner，每 5 秒切换一次') },
      fields: [
        {
          name: 'slides',
          type: 'array',
          label: 'Banner',
          labels: { singular: 'Banner', plural: 'Banner' },
          admin: { components: { RowLabel: titleRowLabel('title') } },
          fields: [
            { name: 'title', type: 'text', label: '标题', required: true, admin: { description: at(`${H} › Banner › 主标题`) } },
            textStyleField('title', '标题'),
            {
              type: 'row',
              fields: [{ name: 'kicker', type: 'text', label: '小标题', admin: { width: '75%', placeholder: '留空不显示', description: at(`${H} › Banner › 主标题上方`) } }, hideField('kicker', '小标题')],
            },
            textStyleField('kicker', '小标题'),
            { name: 'subtitle', type: 'textarea', label: '副标题', admin: { description: at(`${H} › Banner › 主标题下方`, '选填。留空不显示副标题。') } },
            textStyleField('subtitle', '副标题'),
            { name: 'description', type: 'textarea', label: '核心价值介绍', admin: { description: at(`${H} › Banner › 副标题下方`, '选填。留空不显示核心价值介绍。') } },
            textStyleField('description', '核心价值介绍'),
            {
              type: 'row',
              fields: [
                { name: 'quoteButtonText', type: 'text', label: '按钮文字', admin: { width: '75%', description: at(`${H} › Banner › 行动按钮`, '指定跳转后留空显示 Learn More。沿用原按钮时使用原默认文案。') } },
                hideField('quoteButtonText', '按钮'),
              ],
            },
            textStyleField('quoteButtonText', '按钮', { opacity: false }),
            linkField({ label: 'Banner 按钮跳转', location: '首页 › Banner › 仅点击按钮跳转', defaultLabel: '沿用原按钮（默认询盘）', allowNone: true }),
            {
              type: 'row',
              fields: [
                {
                  name: 'desktopImage',
                  type: 'upload',
                  relationTo: 'media',
                  label: '桌面图',
                  filterOptions: { mimeType: { contains: 'image' } },
                  admin: { width: '50%', description: '有图就用所选图片，两张图都留空时用默认实拍图。保存草稿看预览，发布后更新官网。建议 1920×800 px。' },
                },
                {
                  name: 'mobileImage',
                  type: 'upload',
                  relationTo: 'media',
                  label: '手机图',
                  filterOptions: { mimeType: { contains: 'image' } },
                  admin: { width: '50%', description: '手机上优先显示这张图。想让手机跟随桌面图，请将此处留空。建议 1080×1440 px。' },
                },
              ],
            },
            {
              name: 'overlay',
              type: 'number',
              label: '图片遮罩深浅（%）',
              min: 0,
              max: 90,
              defaultValue: 50,
              admin: {
                step: 5,
                description: '设为 0% 可关闭渐变遮罩。图片较亮、文字不易读时可调深一点。',
                components: { Field: '@/admin/components/RangeField#RangeField' },
              },
            },
            { name: 'enabled', type: 'checkbox', label: '启用', defaultValue: true },
            // Keep legacy fields for existing slides without exposing extra destinations.
            { name: 'mediaApproved', type: 'checkbox', admin: { hidden: true } },
            { name: 'replacementNote', type: 'textarea', admin: { hidden: true } },
            { ...linkField({ name: 'quoteLink', location: '首页 › Banner 报价按钮' }), admin: { hidden: true } },
            { name: 'productButtonText', type: 'text', admin: { hidden: true } },
            { name: 'productButtonTextHidden', type: 'checkbox', admin: { hidden: true } },
            { name: 'productButtonTextStyle', type: 'json', admin: { hidden: true } },
            { ...linkField({ name: 'productLink', location: '首页 › Banner 产品按钮' }), admin: { hidden: true } },
            { name: 'product', type: 'relationship', relationTo: 'products', admin: { hidden: true } },
          ],
        },
      ],
    },
    {
      name: 'productLines',
      type: 'group',
      label: '核心生产线',
      admin: { description: at(`${H} › 生产线`, '按产品管理顺序平铺已勾选的核心生产线。展开下方各产线可单独设置首页图片、标题和按钮文字。') },
      fields: [
        ...textFields({ title: HOME_LINES_TEXTS.title, subtitle: HOME_LINES_TEXTS.subtitle, buttonText: HOME_LINES_TEXTS.buttonText }, `${H} › 生产线`, { styled: true }),
        { type: 'row', admin: { condition: () => false }, fields: [
          ...textFields({ inquiryButton: HOME_LINES_TEXTS.inquiryButton }, '首页 › 生产线', { styled: true }),
          linkField({ name: 'inquiryLink', label: '生产线咨询按钮跳转', location: `${H} › 生产线 › 咨询按钮`, defaultLabel: '联系页' }),
        ] },
        { name: 'lineCardEditor', type: 'ui', admin: { components: { Field: '@/admin/components/HomeLineCards#HomeLineCards' } } },
        { name: 'products', type: 'relationship', relationTo: 'products', hasMany: true, label: '旧版手动选取', admin: { hidden: true } },
      ],
    },
    {
      name: 'companyStats',
      type: 'group',
      label: '公司名称通栏与数字',
      admin: { description: at(`${H} › 生产线下方的公司通栏、公司简介按钮下方的数字`, '数字样式与数值随每条数据一起设置。') },
      fields: [
        ...textFields(HOME_STATS_TEXTS, `${H} › 公司数据通栏`, { styled: true }),
        {
          type: 'row',
          fields: [
            { name: 'companyName', type: 'text', label: '通栏公司名', admin: { width: '75%', description: '留空时显示全站公司名。此项只影响首页数据通栏。' } },
            hideField('companyName', '通栏公司名'),
          ],
        },
        textStyleField('companyName', '通栏公司名'),
        {
          name: 'stats',
          type: 'array',
          label: '简介下方的数字和文字',
          labels: { singular: '数据', plural: '数据' },
          maxRows: 5,
          admin: {
            description: `可拖动排序，最多 5 组。数值和英文说明都填写才会显示，发布前请确认数字准确。没有可展示的数据时，默认显示已确认的 ${HOME_COMPANY_FIGURES.map(({ value, label }) => `${value} ${label}`).join('、')}。如需隐藏整组，请在模块设置中关闭「公司数据通栏」。`,
            components: { RowLabel: titleRowLabel('label') },
          },
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'value', type: 'text', label: '数值', required: true, admin: { width: '40%' } },
                { name: 'label', type: 'text', label: '英文说明', required: true, admin: { width: '60%' } },
              ],
            },
            textStyleField('value', '数值'),
            textStyleField('label', '数据标签'),
            // Keep the stored value for existing documents and versions, without an editor control.
            { name: 'source', type: 'text', custom: { allowChinese: true }, admin: { hidden: true } },
          ],
        },
      ],
    },
    {
      type: 'collapsible', label: '关于我们',
      fields: [
        {
          name: 'aboutIntro',
          type: 'group',
          label: '公司简介',
          admin: { description: '左侧显示标题、简介和按钮，右侧仅显示下方设置的一张图片。' },
          fields: [
            ...textFields({ title: HOME_ABOUT_TEXTS.title }, `${H} › 公司简介`, { styled: true }),
            ...styledHomeText('summary', '首页公司介绍', HOME_FACTORY.summary, `${H} › 公司简介`, { multiline: true }),
            ...textFields({ buttonText: HOME_ABOUT_TEXTS.buttonText }, `${H} › 公司简介`, { styled: true }),
            linkField({ name: 'buttonLink', label: '公司简介按钮跳转', location: `${H} › 公司简介按钮`, defaultLabel: '关于我们' }),
            // Retain fields from the previous layout without offering edits that never appear.
            { type: 'row', admin: { condition: () => false }, fields: [
              ...textFields({ kicker: HOME_ABOUT_TEXTS.kicker, companyTitle: HOME_ABOUT_TEXTS.companyTitle }, '首页 › 公司简介', { styled: true }),
              hideField('tags', '全部优势标签'),
              {
                name: 'tags',
                type: 'array',
                label: '优势标签',
                labels: { singular: '标签', plural: '标签' },
                admin: { description: '逐条展开可隐藏；通过每行右侧的菜单可以删除。', components: { RowLabel: titleRowLabel('label') } },
                defaultValue: [
                  { label: 'Reliable Supplier' },
                  { label: 'Extensive Experience' },
                  { label: 'Wide Range of Models' },
                  { label: 'Strict Quality Inspection' },
                ],
                fields: [
                  { name: 'label', type: 'text', label: '标签', required: true },
                  { name: 'visible', type: 'checkbox', label: '在首页显示', defaultValue: true },
                  textStyleField('label', '优势标签'),
                ],
              },
              { name: 'body', type: 'richText', label: '简介正文', admin: { description: at(`${H} › 公司简介 › 正文`) } },
              textStyleField('body', '简介正文'),
              imageField({ name: 'image', label: '公司简介配图', location: `${H} › 公司简介`, hint: '建议 1200×800 px；留空时使用「关于我们 › 公司介绍」配图。' }),
              photoGalleryField(`${H} › 公司简介右侧图集（留空沿用现有单图或关于我们图集）`),
            ] },
          ],
        },
        homeMedia('factory', '右侧图片', '1440×1200 px，主体居中。框内按比例裁切，可在媒体库调整焦点'),
      ],
    },
    {
      name: 'factoryGallery',
      type: 'group',
      label: '厂房展示',
      admin: { condition: () => false },
      fields: [
        ...textFields(HOME_FACTORY_TEXTS, `${H} › 厂房展示`, { styled: true }),
        {
          type: 'row',
          fields: ratioFitFields('images', `${H} › 厂房展示（对下面所有图片生效；单张图片另选了比例时以单张为准）`),
        },
        {
          // 第 3 点：原来的多图字段改成列表，每张图可以单独设链接（迁移时已把原有图片按顺序搬过来）
          name: 'items',
          type: 'array',
          label: '图片',
          labels: { singular: '图片', plural: '图片' },
          admin: { description: at(`${H} › 厂房展示`, '首页 V2 按文件名前缀匹配素材：F01–F06 为工厂，Q01–Q03 为质检和服务。编号后加短横线；F06、Q03 的链接填 YouTube 视频。'), initCollapsed: true },
          fields: [
            imageField({ name: 'image', label: '图片', location: `${H} › 厂房展示`, required: true }),
            linkField({ location: `${H} › 厂房展示 › 点击图片跳转` }),
          ],
        },
      ],
    },
    {
      name: 'services',
      type: 'group',
      // Preserve stored fields and version history without an editor or collapsible heading.
      label: false,
      admin: { hidden: true },
      fields: [
        ...textFields(HOME_SERVICES_TEXTS, `${H} › 需求与服务`, { styled: true }),
        {
          name: 'items',
          type: 'array',
          label: '服务项目',
          labels: { singular: '服务', plural: '服务' },
          admin: { description: '初始 5 项，图标从内置图标库选择；服务名称请按真实情况确认', components: { RowLabel: titleRowLabel('name') } },
          defaultValue: HOME_SERVICES.map(({ icon, name, description }) => ({ icon, name, description })),
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'icon', type: 'select', label: '图标', options: [...SERVICE_ICONS], defaultValue: 'factory', admin: { width: '40%' } },
                { name: 'name', type: 'text', label: '服务名称', required: true, admin: { width: '60%' } },
              ],
            },
            textStyleField('name', '服务名称'),
            homeText('description', '服务详情', undefined, true),
          ],
        },
      ],
    },
    ...HOME_MEDIA.filter(({ key }) => key !== 'factory').map(({ key, label, video }) => ({
      ...homeMedia(key, label, '', video),
      label: false as const,
      admin: { hidden: true },
    })),
    {
      name: 'featuredCases',
      type: 'group',
      label: '客户案例',
      admin: { description: at(`${H} › 客户案例`, '在「案例管理」打开对应案例，勾选「展示到首页」并发布。首页按案例管理中的顺序显示。') },
      fields: [
        ...textFields({
          title: HOME_CASES_TEXTS.title,
          kicker: HOME_CASES_TEXTS.kicker,
          subtitle: HOME_CASES_TEXTS.subtitle,
          allButton: ['标题区查看全部', HOME_CASES_TEXTS.allButton[1], HOME_CASES_TEXTS.allButton[2]],
        }, `${H} › 客户案例`, { styled: true }),
        linkField({ name: 'allLink', label: '查看案例按钮跳转', location: `${H} › 客户案例 › 查看全部`, defaultLabel: '案例列表' }),
        ...textFields({ cardButton: HOME_CASES_TEXTS.cardButton }, `${H} › 客户案例`, { styled: true }),
        { name: 'cases', type: 'relationship', relationTo: 'cases', hasMany: true, maxRows: 3, label: '精选案例', admin: { hidden: true } },
      ],
    },
    { name: 'standalone', type: 'group', label: '关联设备', fields: [
      ...styledHomeText('title', '标题', HOME_MACHINES.title, `${H} › 代表性单机设备`),
      ...styledHomeText('subtitle', '说明', HOME_MACHINES.subtitle, `${H} › 代表性单机设备`, { multiline: true }),
      { name: 'machineColumns', type: 'ui', admin: { components: { Field: '@/admin/components/HomeLineCards#MachineColumns' } } },
    ] },
    {
      name: 'guides', type: 'group', label: '文章中心',
      admin: { description: '在「文章管理」选择已发布文章，勾选「展示到首页」。首页按发布时间从新到旧显示。' },
      fields: [
        ...styledHomeText('title', '标题', HOME_GUIDES.title, `${H} › 文章中心`),
        ...styledHomeText('subtitle', '说明', HOME_GUIDES.subtitle, `${H} › 文章中心`, { multiline: true }),
        ...styledHomeText('buttonText', '查看所有文章', HOME_GUIDES.button, `${H} › 文章中心`, { opacity: false }),
      ],
    },
    {
      name: 'inquiry',
      type: 'group',
      label: '首页询价',
      admin: { description: '首页底部询价区独立设置，留空显示输入框中的默认文案。' },
      fields: [
        ...textFields(HOME_INQUIRY_TEXTS, `${H} › 首页询价`, { styled: true }),
        linkField({ location: `${H} › 首页询价按钮`, defaultLabel: '联系页' }),
        ...styledHomeText('whatsappText', 'WhatsApp 按钮文字', HOME_INQUIRY.whatsappText, `${H} › 首页询价`, { opacity: false }),
        { name: 'custom', type: 'checkbox', label: '使用首页独立文案', defaultValue: false, admin: { hidden: true } },
      ],
    },
    seoGroup(H, 'jk-home-seo', HOME_SEO),
  ])),
})

