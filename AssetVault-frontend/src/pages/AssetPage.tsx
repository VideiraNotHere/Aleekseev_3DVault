import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  compareVersions,
  deleteAsset,
  fileUrl,
  getAsset,
  getCategories,
  restoreVersion,
  updateAsset,
  uploadThumbnail,
} from '../api/client'
import { CompareTable } from '../components/CompareTable'
import { NewVersionForm } from '../components/NewVersionForm'
import { VersionHistory } from '../components/VersionHistory'
import { formatDate, formatSize, shortHash } from '../format'
import { navigate } from '../router'
import { ROLE_LABELS, type AssetDetails, type AssetVersion, type Category, type VersionComparison } from '../types'

// three.js занимает большую часть клиентского кода, поэтому модуль просмотра
// загружается отдельным файлом только при открытии страницы ассета.
const AssetViewer = lazy(() => import('../viewer/AssetViewer'))

export function AssetPage({ id, author }: { id: number; author: string }) {
  const [asset, setAsset] = useState<AssetDetails | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [comparison, setComparison] = useState<VersionComparison | null>(null)
  const [showNewVersion, setShowNewVersion] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const data = await getAsset(id)
      setAsset(data)
      setSelected(data.latestVersion)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ассет не найден')
    }
  }, [id])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  if (error) return <div className="alert">{error}</div>
  if (!asset || selected === null) return <div className="muted pad">Загрузка…</div>

  const version = asset.versions.find((v) => v.number === selected)!

  // Миниатюра формируется в браузере при первом просмотре версии и сохраняется на сервере.
  const saveThumbnail = version.hasThumbnail
    ? undefined
    : async (png: Blob) => {
        await uploadThumbnail(version.id, png)
        setAsset((a) =>
          a ? { ...a, versions: a.versions.map((v) => (v.id === version.id ? { ...v, hasThumbnail: true } : v)) } : a,
        )
      }

  const compare = async (from: number) => setComparison(await compareVersions(asset.id, from, asset.latestVersion))

  const restore = async (v: AssetVersion) => {
    if (!author.trim()) return setError('Укажите имя автора в правом верхнем углу')
    if (!confirm(`Создать версию v${asset.latestVersion + 1} из файлов v${v.number}?`)) return
    await restoreVersion(v.id, author)
    setComparison(null)
    await reload()
  }

  const remove = async () => {
    if (!confirm(`Удалить ассет «${asset.name}» со всеми версиями?`)) return
    await deleteAsset(asset.id)
    navigate('/')
  }

  return (
    <div className="asset-page">
      <div className="breadcrumbs">
        <a href="#/">Каталог</a> / {asset.category} / {asset.name}
      </div>
      <div className="page-head">
        <div>
          <h1>
            {asset.name} <span className={`badge kind kind-${asset.kind.toLowerCase()}`}>{asset.kind === 'Model' ? 'Модель' : 'Материал'}</span>
          </h1>
          <div className="muted">
            {asset.category} · создан {formatDate(asset.createdAt)} · версий: {asset.versions.length}
          </div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setEditing((v) => !v)}>
            Изменить описание
          </button>
          <button className="btn btn-primary" onClick={() => setShowNewVersion(true)}>
            + Новая версия
          </button>
        </div>
      </div>

      {editing && (
        <EditForm
          asset={asset}
          onSaved={(a) => {
            setAsset(a)
            setEditing(false)
          }}
          onDelete={remove}
        />
      )}

      <div className="asset-layout">
        <div className="asset-left">
          <div className="panel viewer-panel">
            <div className="panel-head">
              <h3>
                Предпросмотр v{version.number}
                {version.number !== asset.latestVersion && <span className="badge old">не текущая версия</span>}
              </h3>
            </div>
            <Suspense fallback={<div className="viewer"><div className="viewer-overlay">Загрузка модуля просмотра…</div></div>}>
              <AssetViewer kind={asset.kind} files={version.files} onThumbnail={saveThumbnail} />
            </Suspense>
          </div>

          {comparison && <CompareTable comparison={comparison} onClose={() => setComparison(null)} />}

          <div className="panel">
            <div className="panel-head">
              <h3>Файлы версии v{version.number}</h3>
              <span className="muted small">Всего {formatSize(version.totalSizeBytes)}</span>
            </div>
            <table className="table">
              <thead>
                <tr>
                  <th>Назначение</th>
                  <th>Файл</th>
                  <th>Размер</th>
                  <th>SHA-256</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {version.files.map((f) => (
                  <tr key={f.id}>
                    <td>{ROLE_LABELS[f.role]}</td>
                    <td className="mono">{f.fileName}</td>
                    <td>{formatSize(f.sizeBytes)}</td>
                    <td className="mono muted" title={f.sha256}>
                      {shortHash(f.sha256)}…
                    </td>
                    <td>
                      <a className="link" href={`${fileUrl(f.id)}?download=true`}>
                        Скачать
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="asset-right">
          {showNewVersion && (
            <NewVersionForm
              assetId={asset.id}
              kind={asset.kind}
              author={author}
              onCancel={() => setShowNewVersion(false)}
              onCreated={async () => {
                setShowNewVersion(false)
                setComparison(null)
                await reload()
              }}
            />
          )}
          <div className="panel">
            <div className="panel-head">
              <h3>Описание</h3>
            </div>
            <p className="description">{asset.description ?? <span className="muted">Описание не заполнено</span>}</p>
            <div className="tags">
              {asset.tags.map((t) => (
                <span key={t} className="tag">
                  #{t}
                </span>
              ))}
            </div>
          </div>
          <div className="panel">
            <div className="panel-head">
              <h3>История версий</h3>
            </div>
            <VersionHistory
              versions={asset.versions}
              latest={asset.latestVersion}
              selected={selected}
              onSelect={setSelected}
              onCompare={compare}
              onRestore={restore}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

function EditForm({ asset, onSaved, onDelete }: { asset: AssetDetails; onSaved: (a: AssetDetails) => void; onDelete: () => void }) {
  const [categories, setCategories] = useState<Category[]>([])
  const [name, setName] = useState(asset.name)
  const [description, setDescription] = useState(asset.description ?? '')
  const [categoryId, setCategoryId] = useState(asset.categoryId)
  const [tags, setTags] = useState(asset.tags.join(', '))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getCategories().then(setCategories)
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      onSaved(await updateAsset(asset.id, { name, description, categoryId, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения')
    }
  }

  return (
    <form className="panel form-grid edit-form" onSubmit={submit}>
      <label>
        Название
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <label>
        Категория
        <select value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="wide">
        Описание
        <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="wide">
        Теги
        <input value={tags} onChange={(e) => setTags(e.target.value)} />
      </label>
      {error && <div className="alert wide">{error}</div>}
      <div className="row wide space">
        <button type="button" className="btn btn-danger" onClick={onDelete}>
          Удалить ассет
        </button>
        <button className="btn btn-primary">Сохранить</button>
      </div>
    </form>
  )
}
