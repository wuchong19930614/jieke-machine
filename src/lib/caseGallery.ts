// Keep case-specific gallery settings with the existing photo section JSON.
export type CaseGallery = { columns?: number; description?: string }

export function caseGallery(value: unknown): CaseGallery {
  const settings = (value as { gallery?: CaseGallery } | null)?.gallery
  return {
    columns: [1, 2, 3, 4].includes(settings?.columns ?? 0) ? settings?.columns : undefined,
    description: typeof settings?.description === 'string' ? settings.description : '',
  }
}
