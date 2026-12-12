import { thumbnailUrl } from '../api/client'
import { formatDate, formatSize } from '../format'
import type { AssetVersion } from '../types'

interface Props {
  versions: AssetVersion[]
  latest: number
  selected: number
  onSelect: (number: number) => void
  onCompare: (number: number) => void
  onRestore: (version: AssetVersion) => void
}

export function VersionHistory({ versions, latest, selected, onSelect, onCompare, onRestore }: Props) {
  return (
    <ol className="timeline">
      {versions.map((v) => (
        <li key={v.id} className={`timeline-item ${v.number === selected ? 'selected' : ''}`}>
          <button className="timeline-main" onClick={() => onSelect(v.number)}>
            <span className="timeline-thumb">
              {v.hasThumbnail ? <img src={thumbnailUrl(v.id)} alt="" /> : <span>v{v.number}</span>}
            </span>
            <span className="timeline-text">
              <span className="timeline-title">
                <strong>v{v.number}</strong>
                {v.number === latest && <span className="badge current">текущая</span>}
                {v.restoredFromNumber && <span className="badge restored">откат к v{v.restoredFromNumber}</span>}
              </span>
              <span className="timeline-changelog">{v.changelog}</span>
              <span className="muted small">
                {v.author} · {formatDate(v.createdAt)} · {formatSize(v.totalSizeBytes)}
              </span>
            </span>
          </button>
          {v.number !== latest && (
            <span className="timeline-actions">
              <button className="link" onClick={() => onCompare(v.number)}>
                Сравнить с v{latest}
              </button>
              <button className="link" onClick={() => onRestore(v)}>
                Восстановить
              </button>
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}
