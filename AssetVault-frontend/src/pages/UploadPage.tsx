import { useEffect, useState, type FormEvent } from 'react'
import { createAsset, getCategories } from '../api/client'
import { FilePicker } from '../components/FilePicker'
import { navigate } from '../router'
import type { AssetKind, Category, PendingFile } from '../types'

export function UploadPage({ author }: { author: string }) {
  const [categories, setCategories] = useState<Category[]>([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [kind, setKind] = useState<AssetKind>('Model')
  const [categoryId, setCategoryId] = useState(3)
  const [tags, setTags] = useState('')
  const [changelog, setChangelog] = useState('')
  const [files, setFiles] = useState<PendingFile[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getCategories().then(setCategories)
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!author.trim()) {
      setError('Укажите имя автора в правом верхнем углу')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const asset = await createAsset({ name, description, kind, categoryId, tags, changelog, author, files })
      navigate(`/assets/${asset.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="upload panel" onSubmit={submit}>
      <div className="breadcrumbs">
        <a href="#/">Каталог</a> / Новый ассет
      </div>
      <h1>Загрузка ассета</h1>
      <div className="form-grid">
        <label>
          Название
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={128} placeholder="Например, Деревянный ящик" />
        </label>
        <label>
          Тип
          <div className="segmented">
            <button type="button" className={kind === 'Model' ? 'active' : ''} onClick={() => { setKind('Model'); setCategoryId(3) }}>
              3D-модель
            </button>
            <button type="button" className={kind === 'Material' ? 'active' : ''} onClick={() => { setKind('Material'); setCategoryId(4) }}>
              Текстурный материал
            </button>
          </div>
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
        <label>
          Теги (через запятую)
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="дерево, lowpoly, props" />
        </label>
        <label className="wide">
          Описание
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
        </label>
        <label className="wide">
          Комментарий к версии
          <input value={changelog} onChange={(e) => setChangelog(e.target.value)} placeholder="Первая версия" maxLength={1000} />
        </label>
      </div>
      <h3>Файлы</h3>
      <FilePicker kind={kind} files={files} onChange={setFiles} />
      {error && <div className="alert">{error}</div>}
      <div className="row end">
        <button type="button" className="btn" onClick={() => navigate('/')}>
          Отмена
        </button>
        <button className="btn btn-primary" disabled={busy || files.length === 0}>
          {busy ? 'Загрузка…' : 'Загрузить'}
        </button>
      </div>
    </form>
  )
}
