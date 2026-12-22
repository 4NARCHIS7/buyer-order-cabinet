// Работа с сервером из папки server/. Ключи входа хранятся в браузере, данные на сервере.
import type { Role } from '../domain/order.ts'
import type { Api } from './index.ts'

const KEY = 'buyer-cabinet-session'

type Tokens = Record<Role, string>

let entering: Promise<Tokens> | null = null

/** Первый заход: сервер создаёт посетителю отдельное пространство с учебной заявкой. */
function enter(): Promise<Tokens> {
  const saved = localStorage.getItem(KEY)
  if (saved) return Promise.resolve(JSON.parse(saved))
  entering ??= fetch('api/demo', { method: 'POST' })
    .then(readAnswer)
    .then((tokens: Tokens) => {
      localStorage.setItem(KEY, JSON.stringify(tokens))
      return tokens
    })
    .finally(() => (entering = null))
  return entering
}

async function readAnswer(response: Response) {
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.message ?? 'Сервер не отвечает, попробуйте ещё раз')
  return body
}

async function call(role: Role, method: 'GET' | 'POST', path: string, body?: object) {
  const request = async () => {
    const tokens = await enter()
    return fetch(`api/${path}`, {
      method,
      headers: { authorization: `Bearer ${tokens[role]}`, ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
    })
  }
  let response = await request()
  if (response.status === 401) {
    // Учебное пространство удалили через неделю: заходим заново.
    localStorage.removeItem(KEY)
    response = await request()
  }
  return readAnswer(response)
}

export const serverApi: Api = {
  listOrders: (role) => call(role, 'GET', 'orders'),
  createOrder: (lines) => call('buyer', 'POST', 'orders', { lines }),
  send: (role, orderNumber, command) => call(role, 'POST', `orders/${orderNumber}/commands`, command),
  resetDemo: (point) => call('manager', 'POST', `demo/reset/${point}`),
  invoiceUrl: async (role, order, invoice) =>
    (await call(role, 'POST', `orders/${order.number}/invoices/${invoice.number}/link`)).url,
}
