import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Относительные пути: одна и та же сборка работает и в корне домена,
  // и в подпапке GitHub Pages (https://<логин>.github.io/<репозиторий>/).
  base: './',
  // npm run dev:web открывает страницу, а запросы к API передаёт серверу из npm run dev:server.
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
})
