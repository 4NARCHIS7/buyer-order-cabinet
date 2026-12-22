// Запуск: node server/index.ts. Отдаёт API и собранную страницу из dist.
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import { buildApp } from './app.ts'
import { Store } from './store.ts'

const databasePath = process.env.DATABASE_PATH ?? 'data/cabinet.db'
mkdirSync(dirname(databasePath), { recursive: true })

const store = new Store(databasePath)
const app = await buildApp(store)
await app.register(fastifyStatic, { root: fileURLToPath(new URL('../dist', import.meta.url)) })
await app.listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 3000) })
console.log('Кабинет запущен', app.listeningOrigin)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close()
    store.close()
    process.exit(0)
  })
}
