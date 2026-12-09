import { APIError, type Access, type CollectionBeforeOperationHook, type PayloadRequest } from 'payload'

import { getStaff } from '@/access'

export const blogWriter: Access = ({ req }) => {
  const user = getStaff(req)
  return Boolean(user && (user.role === 'admin' || (user.role === 'editor' && !user.editScope?.limited)))
}

const publicationRequests = new WeakSet<PayloadRequest>()

export function isBlogPublication(req: PayloadRequest) {
  return publicationRequests.has(req)
}

export async function withBlogPublication<T>(req: PayloadRequest, action: () => Promise<T>): Promise<T> {
  publicationRequests.add(req)
  try {
    return await action()
  } finally {
    publicationRequests.delete(req)
  }
}

export const guardBlogStorage: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (['delete', 'deleteByID', 'restoreVersion', 'duplicate'].includes(operation)) {
    throw new APIError('This operation is unavailable for articles.', 403)
  }
  if (operation !== 'create' && operation !== 'update' && operation !== 'updateByID') return args
  if ('duplicateFromID' in args && args.duplicateFromID) {
    throw new APIError('Create articles from the approved article plan.', 403)
  }
  if (publicationRequests.has(req)) return args
  args.draft = true
  args.data = Object.assign({}, args.data, { _status: 'draft' })
  return args
}
