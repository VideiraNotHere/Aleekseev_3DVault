import { useEffect, useState } from 'react'

export type Route = { page: 'catalog' } | { page: 'asset'; id: number } | { page: 'upload' }

function parse(hash: string): Route {
  const asset = hash.match(/^#\/assets\/(\d+)/)
  if (asset) return { page: 'asset', id: Number(asset[1]) }
  if (hash.startsWith('#/upload')) return { page: 'upload' }
  return { page: 'catalog' }
}

/** Минимальная маршрутизация по hash-части адреса: #/, #/assets/5, #/upload. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash))
  useEffect(() => {
    const onChange = () => setRoute(parse(location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export const navigate = (path: string) => {
  location.hash = path
}
