import type { Field } from 'payload'
// 产品列表页、案例列表页、联系我们（技术方案 3.3）
import { textFields, textGroup } from '@/content/defineTexts'
import { CASES_PAGE_TEXTS, CONTACT_PAGE_TEXTS, PRODUCT_LIST_CARD_TEXTS, PRODUCTS_PAGE_TEXTS } from '@/content/texts'
import { at, imageField, linkField, ratioFitFields, seoGroup, titleRowLabel } from '@/fields'
import { productListCardFields } from '@/fields/productListCard'
import { PATHS } from '@/hooks/revalidate'
import { CASES_PER_PAGE_DEFAULT } from '@/lib/constants'

import { editableGlobal } from './helpers'

const { formTitle, ...CONTACT_HEADER_TEXTS } = CONTACT_PAGE_TEXTS

// Keep the previous card fields in the schema and in saved revisions.
function gridFields(): Field[] {
  const fields = productListCardFields()
  const image = fields.find(f => f.type === 'row')!
  const byName = (name: string) => fields.find(f => 'name' in f && f.name === name)!
  const visible = [image, byName('summary'), byName('summaryStyle'), byName('title'), byName('titleStyle')]
  if (image.type === 'row') {
    const [file, ...layout] = image.fields
    file.admin = { ...file.admin, width:'100%', description:'16:9 居中铺满。每行 1 / 2 / 3 / 4 张对应建议 2400×1350、1600×900、1200×675、960×540 px。留空使用产品列表图或主图。' }
    for (const f of layout) f.admin = { ...f.admin, hidden:true }
  }
  return [...visible, { type:'collapsible', label:'旧版卡片设置', admin:{hidden:true}, fields:[
    ...fields.filter(f=>!visible.includes(f)),
    linkField({ name:'imageLink',label:'卡片图片跳转',location:'产品列表 › 点击卡片图片',defaultLabel:'本产品详情页（默认）' }),
  ] }]
}

export const ProductsPage = editableGlobal({
  slug: 'products-page',
  editViews: { livePreview: { Component: '@/admin/components/FittedLivePreview#FittedLivePreview' } },
  label: '产品列表页',
  group: '页面管理',
  refresh: [PATHS.everything],
  description: '列表按产品归属分区，每组按下方「产品列表卡片」的拖拽顺序展示。',
  fields: [
    ...textFields(PRODUCTS_PAGE_TEXTS, '产品列表 › 页头', { styled: true }),
    textGroup('listTexts', '分类与空列表文案', '产品列表 › 分类和空列表', {
      ...PRODUCT_LIST_CARD_TEXTS,
      emptyButton: [...PRODUCT_LIST_CARD_TEXTS.emptyButton, { retired: true }],
      inquiry: ['默认询价按钮','Get a Quote',{retired:true}],
      whatsapp: ['默认 WhatsApp 按钮','WhatsApp',{retired:true}],
      viewDetails: ['默认详情按钮','Learn More',{retired:true,hideable:true}],
    }, { styled: true }),
    { name:'listGroupEditor', type:'ui', admin:{components:{ Field:'@/admin/components/ListGroups#ListGroups' }} },
    {
      type: 'collapsible',
      label: '列表图片设置',
      admin: { hidden:true },
      fields: [
        {
          type: 'row',
          fields: ratioFitFields('listImage', '产品列表 › 生产线列表图', true),
        },
        {
          type: 'row',
          fields: [
            {
              name: 'listImageWidth',
              type: 'select',
              label: '图片占一行的宽度',
              defaultValue: 'default',
              options: [
                { label: '标准（约 43%，与单机一致）', value: 'default' },
                { label: '40%', value: '40' },
                { label: '50%', value: '50' },
                { label: '60%', value: '60' },
              ],
              admin: { width: '50%', description: at('产品列表 › 电脑和平板上图片的宽度', '手机上图片始终在上方占满一行') },
            },
            {
              name: 'listImagePosition',
              type: 'select',
              label: '图片位置',
              defaultValue: 'alternate',
              options: [
                { label: '左右交替（原型默认）', value: 'alternate' },
                { label: '全部在左边', value: 'left' },
                { label: '全部在右边', value: 'right' },
              ],
              admin: { width: '50%', description: at('产品列表 › 电脑和平板上图片在左边还是右边') },
            },
          ],
        },
      ],
    },
    {
      name: 'cards',
      type: 'array',
      label: '产品列表卡片',
      admin: {
        components: { RowLabel: titleRowLabel('title') },
        description: '拖动卡片调整产品列表页顺序。生产线大类按各自第一张有效卡片的位置排列，同类产品集中展示，组内按拖动顺序排列。单机设备单独排序。未添加卡片的产品按「产品管理」顺序排在本组末尾。留空标题时显示产品名称。此处不影响产品详情页。',
      },
      validate: (rows) => {
        if (!Array.isArray(rows)) return true
        const ids = rows.flatMap((row) => {
          if (!row || typeof row !== 'object' || !('product' in row)) return []
          const { product } = row
          const id = product && typeof product === 'object' && 'id' in product ? product.id : product
          return typeof id === 'number' || typeof id === 'string' ? [String(id)] : []
        })
        return new Set(ids).size === ids.length || '同一个产品只能配置一张列表卡片。'
      },
      fields: [
        { name: 'product', type: 'relationship', relationTo: 'products', label: '对应产品', required: true },
        ...gridFields(),
      ],
    },
    seoGroup('产品列表页'),
  ],
})

export const CasesPage = editableGlobal({
  slug: 'cases-page',
  label: '案例列表页',
  group: '页面管理',
  refresh: [PATHS.caseList, PATHS.casePages],
  description: '列表按“案例管理”里拖动的顺序显示全部已发布案例，超过每页数量自动分页',
  fields: [
    ...textFields(CASES_PAGE_TEXTS, '案例列表', { styled: true }),
    {
      name: 'perPage',
      type: 'number',
      label: '每页数量',
      defaultValue: CASES_PER_PAGE_DEFAULT,
      min: 3,
      max: 30,
      admin: { description: at('案例列表 › 每页显示的案例数，超过自动分页', '默认 9 个（桌面 3 列）') },
    },
    seoGroup('案例列表页'),
  ],
})

export const ContactPage = editableGlobal({
  slug: 'contact-page',
  label: '联系我们',
  group: '页面管理',
  refresh: [PATHS.contact],
  description: '联系方式自动取“全站设置”，这里只改标题、简介、配图和标签文字',
  fields: [
    ...textFields(CONTACT_HEADER_TEXTS, '联系我们 › 页面标题及联系方式', { styled: true }),
    imageField({ name: 'image', label: '配图', location: '联系我们 › 联系方式下方' }),
    ...textFields({ formTitle }, '联系我们 › 询盘表单', { styled: true }),
    seoGroup('联系我们'),
  ],
})
