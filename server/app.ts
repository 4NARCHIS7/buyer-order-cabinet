// API кабинета. Правила пути заявки лежат в src/domain/commands.ts, здесь только вход, права и обмен данными.
import { readFileSync } from 'node:fs'
import rateLimit from '@fastify/rate-limit'
import fastify, { type FastifyRequest } from 'fastify'
import { sellerName } from '../src/data/seller.ts'
import { allowedRole, applyCommand, RuleError, type Command } from '../src/domain/commands.ts'
import { renderInvoice } from '../src/domain/invoicePdf.ts'
import { createOrder, type Actor, type NewLine, type Order } from '../src/domain/order.ts'
import { demoPayer, newDemoOrder, sourceOrder } from '../src/domain/seed.ts'
import { simulate } from '../src/domain/simulation.ts'
import { commandSchema, newOrderSchema } from './schemas.ts'
import type { Session, Store } from './store.ts'

const DAY = 24 * 60 * 60 * 1000
const LINK_LIFETIME = 5 * 60 * 1000
const MAX_ORDERS = 20

const file = (path: string) => readFileSync(new URL(path, import.meta.url))
const fonts = {
  regular: file('../src/assets/FiraSansCondensed-Regular.ttf'),
  bold: file('../src/assets/FiraSansCondensed-SemiBold.ttf'),
}

class HttpError extends Error {
  statusCode: number
  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export async function buildApp(store: Store) {
  const app = fastify({
    bodyLimit: 32 * 1024,
    trustProxy: 'loopback, uniquelocal',
    // Лишние поля отклоняем, а строки не превращаем в числа.
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false, discriminator: true, allowUnionTypes: true } },
  })
  await app.register(rateLimit, { max: 240, timeWindow: '1 minute' })

  app.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
    if (error instanceof RuleError) return reply.code(409).send({ message: error.message })
    const status = error.statusCode ?? 500
    if (status >= 500) console.error(error)
    const isOurs = error instanceof HttpError
    return reply.code(status).send({ message: isOurs ? error.message : status === 429 ? 'Слишком много запросов, подождите минуту' : 'Запрос не выполнен' })
  })

  function requireSession(request: FastifyRequest): Session {
    const token = request.headers.authorization?.replace(/^Bearer /, '') ?? ''
    const session = store.findSession(token)
    if (!session) throw new HttpError(401, 'Войдите заново')
    return session
  }

  function requireRole(request: FastifyRequest, role: Actor): Session {
    const session = requireSession(request)
    if (session.role !== role) throw new HttpError(403, 'Недостаточно прав')
    return session
  }

  function requireOrder(session: Session, number: string): Order {
    const order = store.findOrder(session, Number(number))
    if (!order) throw new HttpError(404, 'Заявка не найдена')
    return refresh(session, order)
  }

  /** Выполняет шаги банка и продавца, время которых уже наступило. */
  function refresh(session: Session, order: Order): Order {
    const next = simulate(order, Date.now())
    if (next !== order) store.saveOrder(session.space, next)
    return next
  }

  app.get('/api/health', () => ({ ok: true }))

  // Демонстрационный вход без пароля: у посетителя появляется своё пространство и два входа в него.
  app.post('/api/demo', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, () => {
    store.deleteSpacesOlderThan(Date.now() - 7 * DAY)
    const space = store.createSpace(Date.now())
    store.saveOrder(space, sourceOrder())
    return {
      buyer: store.createSession({ space, role: 'buyer', inn: demoPayer.inn }),
      manager: store.createSession({ space, role: 'manager', inn: null }),
    }
  })

  app.get('/api/orders', (request) => {
    const session = requireSession(request)
    return store.listOrders(session).map((order) => refresh(session, order))
  })

  app.get<{ Params: { number: string } }>('/api/orders/:number', (request) =>
    requireOrder(requireSession(request), request.params.number),
  )

  app.post<{ Body: { lines: NewLine[] } }>('/api/orders', { schema: { body: newOrderSchema } }, (request) => {
    const session = requireRole(request, 'buyer')
    const existing = store.listOrders(session)
    if (existing.length >= MAX_ORDERS) throw new HttpError(409, `В демонстрации не больше ${MAX_ORDERS} заявок`)
    const number = Math.max(...existing.map((order) => order.number)) + 1
    const order = createOrder(number, demoPayer, request.body.lines, new Date().toISOString())
    store.saveOrder(session.space, order)
    return order
  })

  app.post<{ Params: { number: string }; Body: Command }>(
    '/api/orders/:number/commands',
    { schema: { body: commandSchema } },
    (request) => {
      const session = requireRole(request, allowedRole[request.body.type])
      // Чтение, правило и запись идут подряд без ожидания, поэтому два запроса не перемешаются.
      const order = applyCommand(requireOrder(session, request.params.number), request.body, session.role, new Date().toISOString())
      store.saveOrder(session.space, order)
      return order
    },
  )

  // Только для демонстрации: вернуть учебную заявку к данным задания или в начало пути.
  app.post<{ Params: { point: string } }>('/api/demo/reset/:point', (request) => {
    const session = requireRole(request, 'manager')
    const order = request.params.point === 'start' ? newDemoOrder(new Date().toISOString()) : sourceOrder()
    store.saveOrder(session.space, order)
    return order
  })

  // Права проверяем при выдаче ссылки. Сама ссылка случайная и живёт пять минут.
  app.post<{ Params: { number: string; invoice: string } }>('/api/orders/:number/invoices/:invoice/link', (request) => {
    const session = requireSession(request)
    const order = requireOrder(session, request.params.number)
    const invoice = order.invoices.find(({ number }) => number === request.params.invoice)
    if (!invoice) throw new HttpError(404, 'Счёт не найден')
    if (invoice.status === 'void') throw new HttpError(409, 'Этот счёт больше не действует')
    const id = store.createLink(session.space, order.number, request.params.invoice, Date.now() + LINK_LIFETIME)
    return { url: `api/files/${id}` }
  })

  app.get<{ Params: { id: string } }>('/api/files/:id', async (request, reply) => {
    const link = store.findLink(request.params.id, Date.now())
    const order = link && store.findOrder({ space: link.space, role: 'manager', inn: null }, link.orderNumber)
    const invoice = order?.invoices.find(({ number }) => number === link?.invoiceNumber)
    if (!order || !invoice) throw new HttpError(404, 'Ссылка устарела, скачайте счёт ещё раз')
    const pdf = invoice.filename ? file(`../public/${invoice.filename}`) : await renderInvoice(order, invoice, sellerName, fonts)
    return reply
      .type('application/pdf')
      .header('content-disposition', `attachment; filename="invoice-${invoice.number}.pdf"`)
      .header('cache-control', 'private, no-store')
      .send(Buffer.from(pdf))
  })

  return app
}
