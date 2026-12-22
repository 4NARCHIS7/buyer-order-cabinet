// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createOrder } from '../src/domain/order.ts'
import { demoPayer } from '../src/domain/seed.ts'
import { buildApp } from './app.ts'
import { Store } from './store.ts'

async function start() {
  const store = new Store(':memory:')
  const app = await buildApp(store)
  const enter = async () => (await app.inject({ method: 'POST', url: '/api/demo' })).json() as { buyer: string; manager: string }
  const call = (token: string, method: 'GET' | 'POST', url: string, payload?: object) =>
    app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` } })
  return { store, app, enter, call }
}

const pay = { type: 'confirmPayment', invoiceNumber: 'DEMO-853933' }

it('у каждого посетителя своя заявка: изменения одного не видны другому', async () => {
  const { enter, call } = await start()
  const [first, second] = [await enter(), await enter()]
  expect((await call(first.manager, 'POST', '/api/orders/853933/commands', pay)).statusCode).toBe(200)
  expect((await call(first.buyer, 'GET', '/api/orders/853933')).json().invoices[0].status).toBe('paid')
  expect((await call(second.buyer, 'GET', '/api/orders/853933')).json().invoices[0].status).toBe('awaiting')
})

it('без входа 401, чужая роль 403, чужая организация 404', async () => {
  const { app, store, enter, call } = await start()
  expect((await app.inject('/api/orders')).statusCode).toBe(401)

  const { buyer, manager } = await enter()
  expect((await call(buyer, 'POST', '/api/orders/853933/commands', pay)).statusCode).toBe(403)
  expect((await call(manager, 'POST', '/api/orders/853933/commands', { type: 'cancel' })).statusCode).toBe(403)

  const { space } = store.findSession(buyer)!
  const foreign = createOrder(900001, { ...demoPayer, inn: '1111111111' }, [{ clientName: 'Чужой товар', quantity: 1, unit: 'шт.' }], '')
  store.saveOrder(space, foreign)
  expect((await call(buyer, 'GET', '/api/orders/900001')).statusCode).toBe(404)
  expect((await call(buyer, 'GET', '/api/orders')).json()).toHaveLength(1)
  expect((await call(manager, 'GET', '/api/orders/900001')).statusCode).toBe(200)
})

it('нарушение правил отвечает 409, неверные данные 400', async () => {
  const { enter, call } = await start()
  const { buyer, manager } = await enter()
  const ship = await call(manager, 'POST', '/api/orders/853933/commands', { type: 'ship', itemIds: [1] })
  expect([ship.statusCode, ship.json().message]).toEqual([409, 'Отгрузить можно только оплаченные позиции'])
  for (const body of [{ type: 'unknown' }, { type: 'accept', itemId: '1' }, { type: 'cancel', extra: true }]) {
    expect((await call(buyer, 'POST', '/api/orders/853933/commands', body)).statusCode).toBe(400)
  }
  expect((await call(buyer, 'POST', '/api/orders', { lines: [] })).statusCode).toBe(400)
})

it('счёт скачивается по временной ссылке: учебный файл из задания и новый PDF', async () => {
  const { app, enter, call } = await start()
  const { buyer, manager } = await enter()
  const download = async (invoice: string) => {
    const { url } = (await call(buyer, 'POST', `/api/orders/853933/invoices/${invoice}/link`)).json()
    return app.inject(`/${url}`)
  }
  const original = await download('DEMO-853933')
  expect(original.rawPayload.equals(readFileSync('public/invoice-demo.pdf'))).toBe(true)
  expect(original.headers['content-disposition']).toContain('invoice-DEMO-853933.pdf')

  await call(buyer, 'POST', '/api/orders/853933/commands', { type: 'decline', itemId: 1, reason: '' })
  const order = (await call(manager, 'POST', '/api/orders/853933/commands', { type: 'issueInvoice' })).json()
  const old = await call(buyer, 'POST', '/api/orders/853933/invoices/DEMO-853933/link')
  expect(old.statusCode).toBe(409)
  const issued = await download(order.invoices[1].number)
  expect(issued.rawPayload.subarray(0, 5).toString()).toBe('%PDF-')
  expect((await app.inject('/api/files/unknown')).statusCode).toBe(404)
})
