import { cleanTextStyle, textStyleCss, textStyleId, textStyleSelector, type TextStyle } from './textStyle'

export type ArticleText = 'title' | 'excerpt' | 'author' | 'markdown'
export type CategoryText = 'name' | 'description'
export type BlogTypography<K extends string> = Partial<Record<K, TextStyle>>

export function blogTextAttrs(value?: TextStyle) {
  const style = cleanTextStyle(value)
  return style ? { 'data-ts': 'blog-' + textStyleId(JSON.stringify(style)) } : {}
}

export function blogTextCss(styles?: BlogTypography<string>) {
  return Object.values(styles ?? {}).map(value => {
    const style = cleanTextStyle(value)
    const id = blogTextAttrs(value)['data-ts']
    return style && id ? textStyleCss(textStyleSelector(id), style) : ''
  }).join('')
}
