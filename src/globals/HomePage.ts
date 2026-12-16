// 首页配置（技术方案 3.3），模块默认顺序按需求书第二部分
import type { Field } from 'payload'

import { HOME_FACTORY, HOME_GUIDES, HOME_HERO, HOME_INQUIRY, HOME_MACHINES, HOME_MEDIA, HOME_SEO, HOME_SERVICES } from '@/content/homepage'
import { homeMedia, homeText } from '@/fields/homeMedia'
import { textFields } from '@/content/defineTexts'
import {
  CONTACT_BAND_TEXTS,
  HOME_ABOUT_TEXTS,
  HOME_CASES_TEXTS,
  HOME_FACTORY_TEXTS,
  HOME_LINES_TEXTS,
  HOME_SERVICES_TEXTS,
  HOME_STATS_TEXTS,
  UI_BANNER,
} from '@/content/texts'
import { at, hideField, imageField, linkField, photoGalleryField, ratioFitFields, sectionsField, seoGroup, textStyleField, titleRowLabel } from '@/fields'
import { PATHS } from '@/hooks/revalidate'
import { HOME_SECTION_DEFAULT_BACKGROUND, HOME_SECTIONS, SERVICE_ICONS } from '@/lib/constants'

import { editableGlobal } from './helpers'

const H = '首页'
const homeSections = sectionsField(HOME_SECTIONS, H, HOME_SECTION_DEFAULT_BACKGROUND, { imageModules: true })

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

export const HomePage = editableGlobal({
  slug: 'home-page',
  label: '首页',
  group: '页面管理',
  editViews: { livePreview: { Component: '@/admin/components/FittedLivePreview#FittedLivePreview' } },
  refresh: [PATHS.home],
  fields: homeEditors([
    // The public homepage uses a fixed layout. Keep the settings and editor groups in that same order.
    {
      type: 'collapsible', label: '模块显示与背景设置',
      fields: [{
        ...homeSections, label: '模块',
        admin: { ...homeSections.admin, description: '下方编辑区按首页实际展示顺序排列。' },
      }],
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
            // Keep historical values without exposing obsolete controls to editors.
            { name: 'mediaApproved', type: 'checkbox', admin: { hidden: true } },
            { name: 'replacementNote', type: 'textarea', admin: { hidden: true } },
            { name: 'enabled', type: 'checkbox', label: '启用', defaultValue: true },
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
            {
              type: 'row',
              fields: [{ name: 'kicker', type: 'text', label: '小标题', admin: { width: '75%', placeholder: UI_BANNER.kickerDefault[1] } }, hideField('kicker', '小标题')],
            },
            textStyleField('kicker', '小标题'),
            { name: 'title', type: 'text', label: '标题', required: true },
            textStyleField('title', '标题'),
            { name: 'subtitle', type: 'textarea', label: '副标题', admin: { placeholder: HOME_HERO.subtitle } },
            homeText('description', '核心价值介绍', HOME_HERO.description, true),
            textStyleField('subtitle', '副标题'),
            {
              type: 'row',
              fields: [
                { name: 'quoteButtonText', type: 'text', label: '报价按钮', admin: { width: '75%', placeholder: UI_BANNER.quoteButton[1], description: '进入联系页并带入关联产品' } },
                hideField('quoteButtonText', '报价按钮'),
              ],
            },
            textStyleField('quoteButtonText', '报价按钮', { opacity: false }),
            linkField({ name: 'quoteLink', label: '报价按钮跳转', location: `${H} › Banner 报价按钮`, defaultLabel: '联系页（有关联产品时带入产品）' }),
            {
              type: 'row',
              fields: [
                { name: 'productButtonText', type: 'text', label: '产品按钮', admin: { width: '75%', placeholder: UI_BANNER.productButton[1], description: '进入关联产品详情；没有已发布的关联产品时进入产品列表。' } },
                hideField('productButtonText', '产品按钮'),
              ],
            },
            textStyleField('productButtonText', '产品按钮', { opacity: false }),
            linkField({ name: 'productLink', label: '产品按钮跳转', location: `${H} › Banner 产品按钮`, defaultLabel: '关联产品或产品列表' }),
            { name: 'product', type: 'relationship', relationTo: 'products', label: '关联产品', admin: { description: '“查看产品”链接自动取该产品的网址' } },
            linkField({ name: 'link', label: '点击横幅图片跳转', location: `${H} › Banner 图片上文字和按钮以外的地方`, defaultLabel: '不跳转' }),
          ],
        },
      ],
    },
    {
      name: 'productLines',
      type: 'group',
      label: '核心生产线',
      admin: { description: at(`${H} › 生产线`, '按产品管理顺序展示首页 V2 指定的四条已发布核心生产线。缺图时显示带标记的素材样板。') },
      fields: [
        ...textFields(HOME_LINES_TEXTS, `${H} › 生产线`, { styled: true }),
        linkField({ name: 'inquiryLink', label: '生产线咨询按钮跳转', location: `${H} › 生产线 › 咨询按钮`, defaultLabel: '联系页' }),
        { name: 'products', type: 'relationship', relationTo: 'products', hasMany: true, label: '旧版手动选取', admin: { hidden: true } },
      ],
    },
    { name: 'standalone', type: 'group', label: '代表性单机设备', fields: [
      homeText('title', '标题', HOME_MACHINES.title),
      homeText('subtitle', '说明', HOME_MACHINES.subtitle, true),
    ] },
    {
      name: 'companyStats',
      type: 'group',
      label: '公司数据通栏',
      admin: { description: at(`${H} › 公司数据通栏`, '可以为这里单独设置公司名或隐藏公司名') },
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
          label: '数据',
          labels: { singular: '数据', plural: '数据' },
          maxRows: 5,
          admin: { description: '最多 5 组，例如 15+ / Years in Business', components: { RowLabel: titleRowLabel('label') } },
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'value', type: 'text', label: '数值', required: true, admin: { width: '40%' } },
                { name: 'label', type: 'text', label: '标签', required: true, admin: { width: '60%' } },
              ],
            },
            textStyleField('value', '数值'),
            textStyleField('label', '数据标签'),
            { name: 'source', type: 'text', label: '数据依据（仅后台）', admin: { description: '记录可核实的来源。留空时该数字不会出现在首页。' } },
          ],
        },
      ],
    },
    {
      name: 'aboutIntro',
      type: 'group',
      label: '公司简介',
      admin: { description: '首页公司简介右侧图片请在「厂房素材」中更换。' },
      fields: [
        ...textFields(HOME_ABOUT_TEXTS, `${H} › 公司简介`, { styled: true }),
        linkField({ name: 'buttonLink', label: '公司简介按钮跳转', location: `${H} › 公司简介按钮`, defaultLabel: '关于我们' }),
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
        homeText('summary', '首页公司介绍', HOME_FACTORY.summary, true),
        { name: 'body', type: 'richText', label: '简介正文', admin: { description: at(`${H} › 公司简介 › 正文`) } },
        textStyleField('body', '简介正文'),
        { type: 'row', admin: { condition: () => false }, fields: [
          imageField({ name: 'image', label: '公司简介配图', location: `${H} › 公司简介`, hint: '建议 1200×800 px；留空时使用「关于我们 › 公司介绍」配图。' }),
          photoGalleryField(`${H} › 公司简介右侧图集（留空沿用现有单图或关于我们图集）`),
        ] },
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
    { type: 'collapsible', label: '厂房素材', admin: { initCollapsed: false },
      fields: HOME_MEDIA.slice(0, 6).map(({ key, label, video }) =>
        collapsibleEditor(homeMedia(key, label, video ? '16:9 封面及 1920×1080 视频' : '1200×900，4:3', video))) },
    {
      name: 'services',
      type: 'group',
      label: '需求与服务',
      admin: { description: at(`${H} › Solutions for Your Requirements`) },
      fields: [
        ...textFields(HOME_SERVICES_TEXTS, `${H} › 需求与服务`, { styled: true }),
        {
          name: 'items',
          type: 'array',
          label: '服务项目',
          labels: { singular: '服务', plural: '服务' },
          admin: { description: '初始 6 项，图标从内置图标库选择；服务名称请按真实情况确认', components: { RowLabel: titleRowLabel('name') } },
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
    { type: 'collapsible', label: '服务素材', admin: { initCollapsed: false },
      fields: HOME_MEDIA.slice(6).map(({ key, label, video }) =>
        collapsibleEditor(homeMedia(key, label, video ? '16:9 封面及 1920×1080 视频' : '1200×900，4:3', video))) },
    {
      name: 'featuredCases',
      type: 'group',
      label: '客户案例',
      admin: { description: at(`${H} › Customer Case Studies`, '在「案例管理」打开对应案例，勾选「展示到首页」并发布。首页按案例管理中的顺序显示。') },
      fields: [
        ...textFields(HOME_CASES_TEXTS, `${H} › 客户案例`, { styled: true }),
        linkField({ name: 'allLink', label: '查看案例按钮跳转', location: `${H} › 客户案例 › 查看全部`, defaultLabel: '案例列表' }),
        { name: 'cases', type: 'relationship', relationTo: 'cases', hasMany: true, maxRows: 3, label: '精选案例', admin: { hidden: true } },
      ],
    },
    { name: 'guides', type: 'group', label: '文章中心', fields: [
      homeText('title', '标题', HOME_GUIDES.title),
      homeText('subtitle', '说明', HOME_GUIDES.subtitle, true),
      homeText('buttonText', '查看所有文章', HOME_GUIDES.button),
    ] },
    {
      name: 'inquiry',
      type: 'group',
      label: '首页询价',
      admin: { description: 'V4 首页底部询价区。关闭独立设置时，跟随全站设置里的报价引导条。' },
      fields: [
        homeText('whatsappText', 'WhatsApp 按钮文字', HOME_INQUIRY.whatsappText),
        { name: 'custom', type: 'checkbox', label: '使用首页独立文案', defaultValue: false },
        ...textFields(CONTACT_BAND_TEXTS, `${H} › 首页询价`, { styled: true }),
        linkField({ location: `${H} › 首页询价按钮`, defaultLabel: '联系页' }),
      ],
    },
    seoGroup(H, 'jk-home-seo', HOME_SEO),
  ]),
})

