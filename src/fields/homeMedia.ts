import type { Field, GroupField } from 'payload'

export function homeText(name: string, label: string, placeholder?: string, multiline = false): Field {
  const field = {
    name, label,
    admin: { placeholder, description: '填写英文。留空使用示例中的默认文案。' },
  }
  return multiline ? { ...field, type: 'textarea' } : { ...field, type: 'text' }
}

export function homeMedia(name: string, label: string, format: string, video = false, fallback = '默认实拍图'): GroupField {
  return {
    name, label, type: 'group',
    admin: { description: `初始素材为${fallback}。建议规格：${format}。选图会自动切换为使用上传素材。保存草稿后查看预览，发布后同步到首页。可手动切回${fallback}。` },
    fields: [
      {
        name: 'status', type: 'select', label: '素材状态',
        defaultValue: 'sample',
        options: [{ label: fallback, value: 'sample' }, { label: '使用上传素材', value: 'approved' }],
      },
      { name: 'image', type: 'upload', relationTo: 'media', label: video ? '视频封面（无视频时显示为图片）' : '首页图片',
        filterOptions: { mimeType: { contains: 'image' } },
        admin: { components: { Field: '@/admin/components/HomeImageField#HomeImageField' } },
      },
      { name: 'alt', type: 'text', label: '英文 ALT', admin: { description: '留空时使用媒体库的英文 ALT。仅在此位置需单独说明时填写，换图后自动清空此处旧说明。' } },
      // Preserve existing notes in Payload data and version history without showing an editor.
      { name: 'replacementNote', type: 'textarea', custom: { allowChinese: true }, admin: { hidden: true } },
      ...(video ? [{ name: 'videoUrl', type: 'text' as const, label: '真实 YouTube 视频链接' }] : []),
    ],
  }
}
