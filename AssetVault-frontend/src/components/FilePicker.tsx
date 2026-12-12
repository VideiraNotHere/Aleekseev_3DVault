import { useRef, useState, type DragEvent } from 'react'
import { formatSize, guessRole } from '../format'
import { ROLE_LABELS, type AssetKind, type FileRole, type PendingFile } from '../types'

const MODEL_ROLES: FileRole[] = ['Model', 'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AmbientOcclusion', 'Other']
const MATERIAL_ROLES: FileRole[] = ['BaseColor', 'Normal', 'Roughness', 'Metallic', 'AmbientOcclusion', 'Other']

interface Props {
  kind: AssetKind
  files: PendingFile[]
  onChange: (files: PendingFile[]) => void
}

/** Выбор файлов перетаскиванием или через диалог; назначение файла определяется по имени и может быть изменено. */
export function FilePicker({ kind, files, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const roles = kind === 'Model' ? MODEL_ROLES : MATERIAL_ROLES

  const add = (list: FileList | null) => {
    if (!list) return
    const added = Array.from(list).map((file) => {
      const role = guessRole(file.name)
      return { file, role: roles.includes(role) ? role : 'Other' } as PendingFile
    })
    onChange([...files, ...added])
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    add(e.dataTransfer.files)
  }

  return (
    <div>
      <div
        className={`dropzone ${dragOver ? 'over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
      >
        <strong>Перетащите файлы сюда</strong> или нажмите для выбора
        <div className="muted small">Модели: GLB, glTF, OBJ · Текстуры: PNG, JPEG, WebP · до 100 МБ</div>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept=".glb,.gltf,.obj,.png,.jpg,.jpeg,.webp"
          onChange={(e) => {
            add(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
      {files.length > 0 && (
        <table className="table files-table">
          <thead>
            <tr>
              <th>Файл</th>
              <th>Размер</th>
              <th>Назначение</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {files.map((f, i) => (
              <tr key={`${f.file.name}-${i}`}>
                <td className="mono">{f.file.name}</td>
                <td>{formatSize(f.file.size)}</td>
                <td>
                  <select
                    value={f.role}
                    onChange={(e) =>
                      onChange(files.map((x, j) => (j === i ? { ...x, role: e.target.value as FileRole } : x)))
                    }
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <button className="link danger" onClick={() => onChange(files.filter((_, j) => j !== i))}>
                    Убрать
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
