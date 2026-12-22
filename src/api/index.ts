// Экраны работают с заявками только через этот интерфейс и не знают, где они хранятся.
import type { Command } from '../domain/commands.ts'
import type { Invoice, NewLine, Order, Role } from '../domain/order.ts'
import { localApi } from './local.ts'
import { serverApi } from './server.ts'

export interface Api {
  listOrders(role: Role): Promise<Order[]>
  createOrder(lines: NewLine[]): Promise<Order>
  send(role: Role, orderNumber: number, command: Command): Promise<Order>
  /** Вернуть учебную заявку: 'source' к данным задания, 'start' в начало пути. */
  resetDemo(point: 'source' | 'start'): Promise<Order>
  /** Адрес, по которому браузер скачает PDF счёта. */
  invoiceUrl(role: Role, order: Order, invoice: Invoice): Promise<string>
}

// npm run build:server собирает кабинет для сервера, npm run build для GitHub Pages, где сервера нет.
export const api: Api = import.meta.env.MODE === 'server' ? serverApi : localApi
