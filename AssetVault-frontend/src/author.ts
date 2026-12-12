import { useState } from 'react'

const KEY = 'assetvault.author'

/** Имя автора изменений хранится в браузере и подставляется в формы загрузки. */
export function useAuthor(): [string, (name: string) => void] {
  const [author, setAuthor] = useState(() => localStorage.getItem(KEY) ?? '')
  return [
    author,
    (name: string) => {
      localStorage.setItem(KEY, name)
      setAuthor(name)
    },
  ]
}
