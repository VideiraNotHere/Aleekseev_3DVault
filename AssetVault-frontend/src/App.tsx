import { useAuthor } from './author'
import { AssetPage } from './pages/AssetPage'
import { CatalogPage } from './pages/CatalogPage'
import { UploadPage } from './pages/UploadPage'
import { useRoute } from './router'

export default function App() {
  const route = useRoute()
  const [author, setAuthor] = useAuthor()

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <span className="brand-mark">◆</span> AssetVault
        </a>
        <nav>
          <a href="#/" className={route.page === 'catalog' ? 'active' : ''}>
            Каталог
          </a>
          <a href="#/upload" className={route.page === 'upload' ? 'active' : ''}>
            Загрузка
          </a>
        </nav>
        <label className="author">
          Автор
          <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Ваше имя" />
        </label>
      </header>
      <main className="content">
        {route.page === 'catalog' && <CatalogPage />}
        {route.page === 'upload' && <UploadPage author={author} />}
        {route.page === 'asset' && <AssetPage key={route.id} id={route.id} author={author} />}
      </main>
    </div>
  )
}
