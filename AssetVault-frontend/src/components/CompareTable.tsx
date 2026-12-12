import { formatSize, shortHash } from '../format'
import { ROLE_LABELS, type VersionComparison } from '../types'

const STATUS: Record<string, string> = {
  Added: 'Добавлен',
  Removed: 'Удалён',
  Modified: 'Изменён',
  Unchanged: 'Без изменений',
}

export function CompareTable({ comparison, onClose }: { comparison: VersionComparison; onClose: () => void }) {
  return (
    <div className="panel compare">
      <div className="panel-head">
        <h3>
          Сравнение v{comparison.fromNumber} → v{comparison.toNumber}
        </h3>
        <button className="link" onClick={onClose}>
          Закрыть
        </button>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>Назначение</th>
            <th>Статус</th>
            <th>v{comparison.fromNumber}</th>
            <th>v{comparison.toNumber}</th>
          </tr>
        </thead>
        <tbody>
          {comparison.changes.map((c, i) => (
            <tr key={i}>
              <td>{ROLE_LABELS[c.role]}</td>
              <td>
                <span className={`status status-${c.status.toLowerCase()}`}>{STATUS[c.status]}</span>
              </td>
              {[c.from, c.to].map((f, j) => (
                <td key={j}>
                  {f ? (
                    <>
                      <div className="mono">{f.fileName}</div>
                      <div className="muted small">
                        {formatSize(f.sizeBytes)} · {shortHash(f.sha256)}
                      </div>
                    </>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
