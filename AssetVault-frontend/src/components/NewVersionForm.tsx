import { useState, type FormEvent } from 'react'
import { createVersion } from '../api/client'
import type { AssetKind, PendingFile } from '../types'
import { FilePicker } from './FilePicker'

interface Props {
  assetId: number
  kind: AssetKind
  author: string
  onCreated: () => void
  onCancel: () => void
}

export function NewVersionForm({ assetId, kind, author, onCreated, onCancel }: Props) {
  const [changelog, setChangelog] = useState('')
  const [keepUnchanged, setKeepUnchanged] = useState(true)
  const [files, setFiles] = useState<PendingFile[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!author.trim()) {
      setError('Укажите имя автора в правом верхнем углу')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await createVersion(assetId, { changelog, author, keepUnchanged, files })
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel new-version" onSubmit={submit}>
      <div className="panel-head">
        <h3>Новая версия</h3>
        <button type="button" className="link" onClick={onCancel}>
          Отмена
        </button>
      </div>
      <label>
        Что изменилось
        <input value={changelog} onChange={(e) => setChangelog(e.target.value)} required maxLength={1000} placeholder="Например, добавлены металлические уголки" />
      </label>
      <FilePicker kind={kind} files={files} onChange={setFiles} />
      <label className="checkbox">
        <input type="checkbox" checked={keepUnchanged} onChange={(e) => setKeepUnchanged(e.target.checked)} />
        Перенести из текущей версии файлы, которые не заменяются
      </label>
      {error && <div className="alert">{error}</div>}
      <div className="row end">
        <button className="btn btn-primary" disabled={busy || (!keepUnchanged && files.length === 0)}>
          {busy ? 'Загрузка…' : 'Создать версию'}
        </button>
      </div>
    </form>
  )
}
