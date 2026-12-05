import type { Field } from 'payload'

import { imageField, textStyleField, titleRowLabel } from './index'

export function productListCardFields(): Field[] {
  return [

    { name: 'title', type: 'text', label: '卡片标题' },
    textStyleField('title', '卡片标题'),
    { name: 'summary', type: 'textarea', label: '卡片简介' },
    textStyleField('summary', '卡片简介'),
    imageField({ name: 'image', label: '卡片主图', location: '产品列表 › 卡片配图', hint: '生产线横图建议 1920×800 px；单机设备建议 1200×1000 px。单独上传的卡片主图默认按原图比例显示，可在此手动设置。' }),
    {
      name: 'specs',
      type: 'array',
      label: '卡片参数',
      maxRows: 3,
      admin: { description: '最多三组，例如参数名称 Capacity，参数值 1000–3000 kg/h。', components: { RowLabel: titleRowLabel('label') } },
      fields: [
        { name: 'label', type: 'text', label: '参数名称', required: true },
        textStyleField('label', '参数名称'),
        { name: 'value', type: 'text', label: '参数值', required: true },
        textStyleField('value', '参数值'),
      ],
    },
    {
      name: 'materials',
      type: 'array',
      label: '适用物料标签',
      admin: { components: { RowLabel: titleRowLabel('label') } },
      fields: [
        { name: 'label', type: 'text', label: '物料名称', required: true },
        textStyleField('label', '物料名称'),
      ],
    },
    { name: 'detailsLabel', type: 'text', label: '详情按钮文案', admin: { placeholder: 'Learn More' } },
    textStyleField('detailsLabel', '详情按钮', { opacity: false }),
    { name: 'inquiryLabel', type: 'text', label: '询价按钮文案', admin: { placeholder: 'Get a Quote' } },
    textStyleField('inquiryLabel', '询价按钮', { opacity: false }),
    { name: 'whatsappLabel', type: 'text', label: 'WhatsApp 按钮文案', admin: { placeholder: 'WhatsApp' } },
    textStyleField('whatsappLabel', 'WhatsApp 按钮', { opacity: false }),
  ]
}
