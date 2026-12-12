import { useEffect, useRef, useState } from 'react'
import type { AssetFile, AssetKind } from '../types'
import { PreviewScene, type PreviewShape, type SceneStats } from './scene'

interface Props {
  kind: AssetKind
  files: AssetFile[]
  /** Вызывается после загрузки, если для версии ещё нет миниатюры. */
  onThumbnail?: (png: Blob) => void
}

export default function AssetViewer({ kind, files, onThumbnail }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<PreviewScene | null>(null)
  const [stats, setStats] = useState<SceneStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [wireframe, setWireframe] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const [shape, setShape] = useState<PreviewShape>('sphere')
  const filesKey = files.map((f) => f.id).join(',')
  const onThumbnailRef = useRef(onThumbnail)
  const filesRef = useRef(files)

  useEffect(() => {
    onThumbnailRef.current = onThumbnail
    filesRef.current = files
  })

  useEffect(() => {
    const scene = new PreviewScene(containerRef.current!)
    sceneRef.current = scene
    return () => {
      scene.dispose()
      sceneRef.current = null
    }
  }, [])

  useEffect(() => {
    const scene = sceneRef.current!
    let cancelled = false
    scene
      .load(kind, filesRef.current, 'sphere')
      .then(async (s) => {
        if (cancelled) return
        setStats(s)
        setError(null)
        setShape('sphere')
        setWireframe(false)
        if (onThumbnailRef.current) {
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          onThumbnailRef.current(await scene.capture())
        }
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [kind, filesKey])

  return (
    <div className="viewer">
      <div className="viewer-canvas" ref={containerRef} />
      {loading && <div className="viewer-overlay">Загрузка…</div>}
      {error && <div className="viewer-overlay error">{error}</div>}
      <div className="viewer-toolbar">
        {kind === 'Material' &&
          (['sphere', 'cube', 'plane'] as PreviewShape[]).map((s) => (
            <button
              key={s}
              className={`chip ${shape === s ? 'active' : ''}`}
              onClick={() => {
                setShape(s)
                sceneRef.current?.setShape(s)
              }}
            >
              {{ sphere: 'Сфера', cube: 'Куб', plane: 'Плоскость' }[s]}
            </button>
          ))}
        <button
          className={`chip ${wireframe ? 'active' : ''}`}
          onClick={() => {
            sceneRef.current?.setWireframe(!wireframe)
            setWireframe(!wireframe)
          }}
        >
          Каркас
        </button>
        <button
          className={`chip ${autoRotate ? 'active' : ''}`}
          onClick={() => {
            sceneRef.current?.setAutoRotate(!autoRotate)
            setAutoRotate(!autoRotate)
          }}
        >
          Вращение
        </button>
        <button className="chip" onClick={() => sceneRef.current?.resetCamera()}>
          Сбросить вид
        </button>
      </div>
      {stats && (
        <div className="viewer-stats">
          <span>Треугольников: {stats.triangles.toLocaleString('ru-RU')}</span>
          <span>Вершин: {stats.vertices.toLocaleString('ru-RU')}</span>
          <span>Мешей: {stats.meshes}</span>
          <span>Загрузка: {stats.loadMs} мс</span>
        </div>
      )}
    </div>
  )
}
