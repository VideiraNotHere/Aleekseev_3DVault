import type {
  AssetDetails,
  AssetKind,
  AssetListItem,
  AssetVersion,
  Category,
  PagedResult,
  PendingFile,
  Tag,
  VersionComparison,
} from '../types'

async function handle<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `HTTP ${response.status}`
    try {
      const body = await response.json()
      message = body.title ?? message
    } catch {
      /* ответ без тела */
    }
    throw new Error(message)
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T)
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export interface SearchParams {
  search?: string
  kind?: AssetKind | ''
  categoryId?: number | null
  tag?: string | null
  sort?: string
  page?: number
  pageSize?: number
}

export function searchAssets(params: SearchParams): Promise<PagedResult<AssetListItem>> {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  })
  return fetch(`/api/assets?${query}`).then((r) => handle(r))
}

export const getAsset = (id: number) => fetch(`/api/assets/${id}`).then((r) => handle<AssetDetails>(r))
export const getCategories = () => fetch('/api/categories').then((r) => handle<Category[]>(r))
export const getTags = () => fetch('/api/tags').then((r) => handle<Tag[]>(r))

function appendFiles(form: FormData, files: PendingFile[]) {
  files.forEach(({ file, role }) => {
    form.append('Files', file)
    form.append('Roles', role)
  })
}

export interface CreateAssetInput {
  name: string
  description: string
  kind: AssetKind
  categoryId: number
  tags: string
  changelog: string
  author: string
  files: PendingFile[]
}

export function createAsset(input: CreateAssetInput): Promise<AssetDetails> {
  const form = new FormData()
  form.append('Name', input.name)
  form.append('Description', input.description)
  form.append('Kind', input.kind)
  form.append('CategoryId', String(input.categoryId))
  form.append('Tags', input.tags)
  form.append('Changelog', input.changelog)
  form.append('Author', input.author)
  appendFiles(form, input.files)
  return fetch('/api/assets', { method: 'POST', body: form }).then((r) => handle(r))
}

export function createVersion(
  assetId: number,
  input: { changelog: string; author: string; keepUnchanged: boolean; files: PendingFile[] },
): Promise<AssetVersion> {
  const form = new FormData()
  form.append('Changelog', input.changelog)
  form.append('Author', input.author)
  form.append('KeepUnchanged', String(input.keepUnchanged))
  appendFiles(form, input.files)
  return fetch(`/api/assets/${assetId}/versions`, { method: 'POST', body: form }).then((r) => handle(r))
}

export const updateAsset = (
  id: number,
  dto: { name: string; description: string; categoryId: number; tags: string[] },
) => fetch(`/api/assets/${id}`, json('PUT', dto)).then((r) => handle<AssetDetails>(r))

export const deleteAsset = (id: number) => fetch(`/api/assets/${id}`, { method: 'DELETE' }).then((r) => handle<void>(r))

export const restoreVersion = (versionId: number, author: string) =>
  fetch(`/api/versions/${versionId}/restore`, json('POST', { author })).then((r) => handle<AssetVersion>(r))

export const compareVersions = (assetId: number, from: number, to: number) =>
  fetch(`/api/assets/${assetId}/compare?from=${from}&to=${to}`).then((r) => handle<VersionComparison>(r))

export function uploadThumbnail(versionId: number, png: Blob): Promise<void> {
  const form = new FormData()
  form.append('file', png, 'thumbnail.png')
  return fetch(`/api/versions/${versionId}/thumbnail`, { method: 'PUT', body: form }).then((r) => handle(r))
}

export const fileUrl = (fileId: number) => `/api/files/${fileId}/content`
export const thumbnailUrl = (versionId: number) => `/api/versions/${versionId}/thumbnail`
