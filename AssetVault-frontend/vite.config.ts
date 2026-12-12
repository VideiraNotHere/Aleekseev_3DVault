import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// В режиме разработки запросы /api перенаправляются на сервер ASP.NET Core.
export default defineConfig({
  plugins: [react()],
  // Модуль просмотра с three.js вынесен в отдельный файл и загружается по требованию.
  build: { chunkSizeWarningLimit: 700 },
  server: {
    port: 5174,
    proxy: { '/api': 'http://localhost:5280' },
  },
})
