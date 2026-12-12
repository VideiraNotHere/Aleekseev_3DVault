import { thumbnailUrl } from '../api/client'
import { formatSize } from '../format'
import { navigate } from '../router'
import type { AssetListItem } from '../types'

export function AssetCard({ asset }: { asset: AssetListItem }) {
  return (
    <button className="card asset-card" onClick={() => navigate(`/assets/${asset.id}`)}>
      <div className="thumb">
        {asset.hasThumbnail && asset.latestVersionId ? (
          <img src={thumbnailUrl(asset.latestVersionId)} alt={asset.name} loading="lazy" />
        ) : (
          <span className="thumb-placeholder">{asset.kind === 'Model' ? '◆' : '▦'}</span>
        )}
        <span className="badge version">v{asset.latestVersion}</span>
        <span className={`badge kind kind-${asset.kind.toLowerCase()}`}>{asset.kind === 'Model' ? 'Модель' : 'Материал'}</span>
      </div>
      <div className="card-body">
        <div className="card-title">{asset.name}</div>
        <div className="muted small">
          {asset.category} · {formatSize(asset.totalSizeBytes)}
        </div>
        <div className="tags">
          {asset.tags.slice(0, 3).map((t) => (
            <span key={t} className="tag">
              #{t}
            </span>
          ))}
        </div>
      </div>
    </button>
  )
}
