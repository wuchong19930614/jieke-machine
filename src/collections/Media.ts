// 媒体库（技术方案 3.6、5.4）：图片和 PDF 存 Vercel Blob，前台直接读 Blob 地址
import { APIError, ValidationError } from 'payload'
import type { CollectionAfterChangeHook, CollectionBeforeChangeHook, CollectionConfig } from 'payload'

import { isContentRole, isLoggedIn } from '@/access'
import { descriptiveAlt } from '@/content/imageAlt'
import { at } from '@/fields'
import { blockReferencedMediaDelete } from '@/hooks/mediaGuard'
import { chineseChars, describeChars } from '@/hooks/publishChecks'
import { PATHS, revalidate } from '@/hooks/revalidate'
import { MEDIA_USAGES } from '@/lib/constants'

const MB = 1024 * 1024
const IMAGE_MAX = 20 * MB
const PDF_MAX = 30 * MB
// Vercel 图片优化要求源图宽高都不超过 8192 像素
const MAX_DIMENSION = 8192

const checkFile: CollectionBeforeChangeHook = ({ data, originalDoc, req }) => {
  const invalidAlt = (message: string) => new ValidationError({
    collection: 'media',
    errors: [{ path: 'alt', label: '替代文字', message }],
  }, req.t)
  const usage = data.usage === undefined ? originalDoc?.usage : data.usage
  const mime = String(data.mimeType ?? originalDoc?.mimeType ?? '')
  if (usage === 'decorative') {
    if (!mime.startsWith('image/')) throw new APIError('只有图片可以标记为纯装饰。', 400, null, true)
    // The existing column is NOT NULL. Store an empty string, not a placeholder.
    data.alt = ''
  } else if (mime.startsWith('image/') && (data.alt !== undefined || originalDoc?.usage === 'decorative' || !originalDoc)
    && !descriptiveAlt(data.alt ?? originalDoc?.alt)) {
    throw invalidAlt('请用英文描述图片内容，不能只填数字、文件名或网址。')
  }
  // 和发布前检查同一套规则：全角标点也算中文
  const altChars = typeof data?.alt === 'string' ? chineseChars(data.alt) : []
  if (altChars.length) {
    throw invalidAlt(`替代文字含有中文字符 ${describeChars(altChars)}。请切换到英文输入法用英文填写。`)
  }
  const size = typeof data?.filesize === 'number' ? data.filesize : 0
  // 提示带上这个文件的实际大小，业务人员知道要压缩到多少
  const actual = `这个文件约 ${(size / MB).toFixed(1)}MB`
  if (mime.startsWith('image/') && size > IMAGE_MAX) throw new APIError(`图片不能超过 20MB（${actual}），请压缩后再上传`, 400, null, true)
  if (mime === 'application/pdf' && size > PDF_MAX) throw new APIError(`PDF 不能超过 30MB（${actual}），请压缩后再上传`, 400, null, true)
  const width = typeof data?.width === 'number' ? data.width : undefined
  const height = typeof data?.height === 'number' ? data.height : undefined
  if (mime.startsWith('image/') && ((width !== undefined && width > MAX_DIMENSION) || (height !== undefined && height > MAX_DIMENSION))) {
    const dims = width !== undefined && height !== undefined ? `${width}×${height}` : `${width ?? height} 像素`
    throw new APIError(`图片宽或高不能超过 ${MAX_DIMENSION} 像素（这张是 ${dims}），请缩小后再上传`, 400, null, true)
  }
  return data
}

// 修改替代文字、说明、焦点或替换文件后，引用它的静态页面要重新生成；用到的位置很多，直接刷新全站。
// 新上传的文件还没有页面引用，删除前又已确认没有引用，这两种情况不用刷新
const refreshAfterUpdate: CollectionAfterChangeHook = ({ doc, operation, req }) => {
  if (operation === 'update') revalidate(req, [PATHS.everything])
  return doc
}

// 没有配置 Blob 时（本地开发），文件由 Payload 自己提供，需要允许匿名读取
export const mediaPubliclyServedByPayload = !process.env.BLOB_READ_WRITE_TOKEN

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: '媒体', plural: '媒体库' },
  admin: {
    group: '媒体库',
    useAsTitle: 'alt',
    defaultColumns: ['filename', 'alt', 'usage', 'filesize', 'updatedAt'],
    listSearchableFields: ['alt', 'filename', 'caption'],
  },
  access: {
    read: mediaPubliclyServedByPayload ? () => true : isLoggedIn,
    create: isContentRole,
    update: isContentRole,
    delete: isContentRole,
  },
  custom: mediaPubliclyServedByPayload ? { totp: { disableAccessWrapper: { read: true } } } : undefined,
  upload: {
    staticDir: 'media',
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'application/pdf'],
    focalPoint: true,
    crop: false,
    adminThumbnail: 'thumbnail',
    // 只生成后台缩略图；前台尺寸交给 Vercel 图片优化（技术方案 5.4）
    imageSizes: [{ name: 'thumbnail', width: 400, withoutEnlargement: true }],
  },
  hooks: {
    beforeChange: [checkFile],
    afterChange: [refreshAfterUpdate],
    beforeDelete: [blockReferencedMediaDelete],
  },
  fields: [
    { name: 'mediaResolutionNotice', type: 'ui', admin: { components: { Field: '@/admin/components/MediaResolutionNotice#MediaResolutionNotice' } } },
    {
      name: 'alt',
      type: 'text',
      label: '替代文字',
      required: true,
      admin: {
        condition: (_, sibling) => sibling?.usage !== 'decorative',
        description: at('图片的替代文字：读屏软件朗读、图片加载失败时显示，搜索引擎也会读取', '用 5–15 个英文单词描述画面，不能只填数字、文件名或网址。换图时请同步更新。纯装饰图在用途选择「纯装饰图片」，PDF 填标题。'),
      },
    },
    {
      name: 'usage',
      type: 'select',
      label: '用途',
      options: [...MEDIA_USAGES],
      defaultValue: 'other',
      admin: { description: at('不在前台显示', '便于在媒体库里筛选') },
    },
    { name: 'caption', type: 'text', label: '图片说明', admin: { description: at('图片放大层下方的说明（选填）') } },
    {
      name: 'licenseNote',
      type: 'textarea',
      label: '授权说明',
      custom: { allowChinese: true },
      admin: { description: at('不在前台显示', '记录图片来源和使用授权') },
    },
  ],
}
