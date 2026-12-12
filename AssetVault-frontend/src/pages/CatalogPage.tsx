import { useEffect, useState } from 'react'
import { getCategories, getTags, searchAssets } from '../api/client'
import { AssetCard } from '../components/AssetCard'
import { navigate } from '../router'
import type { AssetKind, AssetListItem, Category, Tag } from '../types'

const PAGE_SIZE = 12

export function CatalogPage() {
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [kind, setKind] = useState<AssetKind | ''>('')
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [tag, setTag] = useState<string | null>(null)
  const [sort, setSort] = useState('updated')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<AssetListItem[]>([])
  const [total, setTotal] = useState(0)
  const [categories, setCategories] = useState<Category[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getCategories().then(setCategories)
    getTags().then(setTags)
  }, [])

  // Запрос к серверу отправляется через 300 мс после окончания ввода, а не на каждый символ.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let cancelled = false
    searchAssets({ search: debounced, kind, categoryId, tag, sort, page, pageSize: PAGE_SIZE })
      .then((r) => {
        if (cancelled) return
        setItems(r.items)
        setTotal(r.total)
        setError(null)
      })
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [debounced, kind, categoryId, tag, sort, page])

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v)
    setPage(1)
  }

  return (
    <div className="catalog">
      <aside className="filters">
        <input
          className="search"
          placeholder="Поиск по названию, описанию, тегам"
          value={search}
          onChange={(e) => resetPage(setSearch)(e.target.value)}
        />
        <div className="filter-group">
          <div className="filter-title">Тип</div>
          <div className="segmented">
            {([['', 'Все'], ['Model', 'Модели'], ['Material', 'Материалы']] as const).map(([value, label]) => (
              <button key={value} className={kind === value ? 'active' : ''} onClick={() => resetPage(setKind)(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-group">
          <div className="filter-title">Категория</div>
          <button className={`filter-item ${categoryId === null ? 'active' : ''}`} onClick={() => resetPage(setCategoryId)(null)}>
            Все категории
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              className={`filter-item ${categoryId === c.id ? 'active' : ''}`}
              onClick={() => resetPage(setCategoryId)(c.id)}
            >
              {c.name}
              <span className="count">{c.assetsCount}</span>
            </button>
          ))}
        </div>
        {tags.length > 0 && (
          <div className="filter-group">
            <div className="filter-title">Теги</div>
            <div className="tags">
              {tags.map((t) => (
                <button
                  key={t.id}
                  className={`tag tag-btn ${tag === t.name ? 'active' : ''}`}
                  onClick={() => resetPage(setTag)(tag === t.name ? null : t.name)}
                >
                  #{t.name} <span className="count">{t.assetsCount}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      <section className="catalog-main">
        <div className="page-head">
          <div>
            <h1>Каталог ассетов</h1>
            <div className="muted">Найдено: {total}</div>
          </div>
          <div className="row">
            <select value={sort} onChange={(e) => resetPage(setSort)(e.target.value)}>
              <option value="updated">Сначала обновлённые</option>
              <option value="name">По названию</option>
              <option value="versions">По числу версий</option>
            </select>
            <button className="btn btn-primary" onClick={() => navigate('/upload')}>
              + Загрузить ассет
            </button>
          </div>
        </div>
        {error && <div className="alert">{error}</div>}
        {items.length === 0 && !error ? (
          <div className="empty">Ассеты не найдены. Измените фильтры или загрузите новый ассет.</div>
        ) : (
          <div className="grid">
            {items.map((a) => (
              <AssetCard key={a.id} asset={a} />
            ))}
          </div>
        )}
        {pages > 1 && (
          <div className="pager">
            <button className="btn" disabled={page === 1} onClick={() => setPage(page - 1)}>
              ← Назад
            </button>
            <span>
              Страница {page} из {pages}
            </span>
            <button className="btn" disabled={page === pages} onClick={() => setPage(page + 1)}>
              Вперёд →
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
