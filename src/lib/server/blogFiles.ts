import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rmdir, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { BlobPreconditionFailedError, get, put } from '@vercel/blob'

export interface BlogFiles {
  read(path: string): Promise<{ text: string; etag: string } | null>
  write(path: string, text: string, previous: string | null): Promise<boolean>
}

export function digest(text: string) {
  return createHash('sha256').update(text).digest('hex')
}

export function privateBlogFiles(token: string, store: string, prefix = 'blog/v1/'): BlogFiles {
  const match = /^vercel_blob_rw_([a-z0-9]+)_/i.exec(token)
  if (!match || match[1].toLowerCase() !== store.toLowerCase()) throw new Error('BLOG_BLOB_STORE_MISMATCH')
  return {
    async read(path) {
      const file = await get(prefix + path, { access: 'private', token, useCache: false })
      if (!file) return null
      if (file.statusCode !== 200) throw new Error('BLOG_BLOB_UNEXPECTED_STATUS')
      return { text: await new Response(file.stream).text(), etag: file.blob.etag }
    },
    async write(path, text, previous) {
      try {
        await put(prefix + path, text, {
          access: 'private', token, addRandomSuffix: false, allowOverwrite: previous !== null,
          ifMatch: previous ?? undefined,
          contentType: path.endsWith('.md') ? 'text/markdown; charset=utf-8' : 'application/json',
        })
        return true
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError) return false
        // SDK 2.8.2 surfaces create-only conflicts as a generic BlobError.
        if (previous === null && (await this.read(path))) return false
        throw error
      }
    },
  }
}

function hasCode(error: unknown, code: string) {
  return error instanceof Error && 'code' in error && error.code === code
}

export function localBlogFiles(directory: string): BlogFiles {
  const root = resolve(directory)
  const filename = (path: string) => {
    if (!/^[a-z0-9/-]+\.(md|json)$/.test(path)) throw new Error('BLOG_INVALID_PATH')
    return resolve(root, path)
  }
  return {
    async read(path) {
      try {
        const text = await readFile(filename(path), 'utf8')
        return { text, etag: digest(text) }
      } catch (error) {
        if (hasCode(error, 'ENOENT')) return null
        throw error
      }
    },
    async write(path, text, previous) {
      const file = filename(path)
      await mkdir(resolve(file, '..'), { recursive: true })
      const lock = file + '.lock'
      for (let attempt = 0; ; attempt++) {
        try {
          await mkdir(lock)
          break
        } catch (error) {
          if (!hasCode(error, 'EEXIST') || attempt === 79) throw error
          await delay(25)
        }
      }
      const temp = file + '.' + randomUUID()
      try {
        if (((await this.read(path))?.etag ?? null) !== previous) return false
        await writeFile(temp, text, { encoding: 'utf8', flag: 'wx', flush: true })
        await rename(temp, file)
        return true
      } finally {
        try {
          await unlink(temp).catch((error: unknown) => { if (!hasCode(error, 'ENOENT')) throw error })
        } finally {
          await rmdir(lock)
        }
      }
    },
  }
}

export function configuredBlogFiles(): BlogFiles | null {
  const token = process.env.BLOG_BLOB_READ_WRITE_TOKEN
  const store = process.env.BLOG_BLOB_STORE_ID
  const directory = process.env.BLOG_LOCAL_DIRECTORY
  if (token || store) {
    const mediaStore = /^vercel_blob_rw_([a-z0-9]+)_/i.exec(process.env.BLOB_READ_WRITE_TOKEN ?? '')?.[1]
    if (!token || !store || directory || mediaStore?.toLowerCase() === store.toLowerCase()) throw new Error('BLOG_STORAGE_CONFIGURATION_INVALID')
    return privateBlogFiles(token, store)
  }
  if (directory && !process.env.VERCEL) return localBlogFiles(directory)
  return null
}
