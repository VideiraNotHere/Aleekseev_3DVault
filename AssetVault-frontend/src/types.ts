export type AssetKind = 'Model' | 'Material'
export type FileRole = 'Model' | 'BaseColor' | 'Normal' | 'Roughness' | 'Metallic' | 'AmbientOcclusion' | 'Other'
export type ChangeStatus = 'Added' | 'Removed' | 'Modified' | 'Unchanged'

export interface Category {
  id: number
  name: string
  assetsCount: number
}

export interface Tag {
  id: number
  name: string
  assetsCount: number
}

export interface AssetListItem {
  id: number
  name: string
  kind: AssetKind
  category: string
  tags: string[]
  latestVersion: number
  latestVersionId: number | null
  hasThumbnail: boolean
  totalSizeBytes: number
  updatedAt: string
}

export interface PagedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface AssetFile {
  id: number
  role: FileRole
  fileName: string
  contentType: string
  sizeBytes: number
  sha256: string
}

export interface AssetVersion {
  id: number
  number: number
  changelog: string
  author: string
  createdAt: string
  hasThumbnail: boolean
  restoredFromNumber: number | null
  totalSizeBytes: number
  files: AssetFile[]
}

export interface AssetDetails {
  id: number
  name: string
  description: string | null
  kind: AssetKind
  categoryId: number
  category: string
  tags: string[]
  createdAt: string
  updatedAt: string
  latestVersion: number
  versions: AssetVersion[]
}

export interface FileChange {
  role: FileRole
  status: ChangeStatus
  from: AssetFile | null
  to: AssetFile | null
}

export interface VersionComparison {
  assetId: number
  fromNumber: number
  toNumber: number
  changes: FileChange[]
}

export interface PendingFile {
  file: File
  role: FileRole
}

export const ROLE_LABELS: Record<FileRole, string> = {
  Model: 'Модель',
  BaseColor: 'Base color',
  Normal: 'Normal map',
  Roughness: 'Roughness',
  Metallic: 'Metallic',
  AmbientOcclusion: 'Ambient occlusion',
  Other: 'Другое',
}
