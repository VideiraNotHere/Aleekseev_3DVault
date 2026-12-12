import type { FileRole } from './types'

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`
}

const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const formatDate = (iso: string) => dateFmt.format(new Date(iso))

/** Определяет назначение файла по имени и расширению (crate_normal.png → Normal). */
export function guessRole(fileName: string): FileRole {
  const name = fileName.toLowerCase()
  if (/\.(glb|gltf|obj)$/.test(name)) return 'Model'
  if (/(normal|_nrm|_n\.)/.test(name)) return 'Normal'
  if (/(rough)/.test(name)) return 'Roughness'
  if (/(metal)/.test(name)) return 'Metallic'
  if (/(_ao|occlusion)/.test(name)) return 'AmbientOcclusion'
  if (/(base|albedo|diffuse|color|col)/.test(name)) return 'BaseColor'
  return /\.(png|jpe?g|webp)$/.test(name) ? 'BaseColor' : 'Other'
}

export const shortHash = (sha: string) => sha.slice(0, 10)
