// Работа без сервера: заявки лежат в localStorage этого браузера, правила те же.
import boldFont from '../assets/FiraSansCondensed-SemiBold.ttf?url'
import regularFont from '../assets/FiraSansCondensed-Regular.ttf?url'
import { sellerName } from '../data/seller.ts'
import { applyCommand } from '../domain/commands.ts'
import { createOrder, type Order } from '../domain/order.ts'
import { demoPayer, newDemoOrder, sourceOrder } from '../domain/seed.ts'
import { simulate } from '../domain/simulation.ts'
import type { Api } from './index.ts'

const KEY = 'buyer-cabinet-orders'
const now = () => new Date().toISOString()

function read(): Order[] {
  let saved: Order[]
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '')
  } catch {
    // Первый заход или испорченная запись: начинаем с заявки из задания.
    saved = [sourceOrder()]
  }
  return saved.map((order) => simulate(order, Date.now()))
}

function write(order: Order): Order {
  const others = read().filter(({ number }) => number !== order.number)
  localStorage.setItem(KEY, JSON.stringify([order, ...others].sort((a, b) => b.number - a.number)))
  return order
}

const loadFont = async (url: string) => (await fetch(url)).arrayBuffer()

export const localApi: Api = {
  async listOrders() {
    return read()
  },

  async createOrder(lines) {
    const number = Math.max(...read().map((order) => order.number)) + 1
    return write(createOrder(number, demoPayer, lines, now()))
  },

  async send(role, orderNumber, command) {
    const order = read().find(({ number }) => number === orderNumber)
    if (!order) throw new Error('Заявка не найдена')
    return write(applyCommand(order, command, role, now()))
  },

  async resetDemo(point) {
    return write(point === 'start' ? newDemoOrder(now()) : sourceOrder())
  },

  async invoiceUrl(_role, order, invoice) {
    if (invoice.filename) return invoice.filename
    // Библиотека для PDF большая, поэтому загружается только по нажатию.
    const { renderInvoice } = await import('../domain/invoicePdf.ts')
    const [regular, bold] = await Promise.all([loadFont(regularFont), loadFont(boldFont)])
    const pdf = await renderInvoice(order, invoice, sellerName, { regular, bold })
    return URL.createObjectURL(new Blob([pdf as BlobPart], { type: 'application/pdf' }))
  },
}
