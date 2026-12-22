// Модель заявки. Одни и те же типы используют кабинет, экран менеджера и сервер.

export type Role = 'buyer' | 'manager'
/** Банк в кабинет не входит: его ответы создаёт имитация. */
export type Actor = Role | 'bank'

/** Предложение менеджера по одной строке заявки. */
export interface Offer {
  supplierName: string
  sku: string | null
  /** Цена за единицу в копейках: целые числа складываются без ошибок. */
  unitPriceKopecks: number
  /** Срок отгрузки словами, например «2-3 рабочих дня после оплаты». */
  shippingEta: string | null
  /** Чем товар отличается от просьбы. null: согласовывать нечего. */
  difference: string | null
}

export interface Item {
  id: number
  clientName: string
  quantity: number
  unit: string
  /** null: товара и цены пока нет. Поэтому показать «0 ₽» здесь не из чего. */
  offer: Offer | null
  /** Подбор закончен, товара нет. */
  notFound: boolean
  /** Решение покупателя по отличию. null: отличий нет или товара ещё нет. */
  approval: 'pending' | 'accepted' | null
  /** Замена, от которой покупатель отказался. Менеджер видит её при новом подборе. */
  declined: { supplierName: string; reason: string } | null
  delivery: 'none' | 'shipped' | 'received'
}

export type OfferedItem = Item & { offer: Offer }

/** Последняя попытка оплаты из кабинета. */
export interface Payment {
  status: 'processing' | 'failed'
  at: string
  /** Только для имитации: какой ответ банка выбрал посетитель. */
  willFail: boolean
}

export interface Invoice {
  number: string
  itemIds: number[]
  totalKopecks: number
  status: 'awaiting' | 'paid' | 'void'
  payment?: Payment
  /** Готовый файл из папки public. null: PDF собирается из данных счёта. */
  filename: string | null
}

export interface Payer {
  name: string
  inn: string
  kpp: string
  address: string
  email: string
}

export interface HistoryEntry {
  at: string
  by: Actor
  text: string
}

export interface Order {
  number: number
  payer: Payer
  /** Общая стадия. Подбор, оплата и отгрузка внутри inWork идут независимо и видны из строк и счетов. */
  stage: 'sent' | 'checking' | 'inWork' | 'done' | 'cancelled'
  items: Item[]
  invoices: Invoice[]
  history: HistoryEntry[]
  /** true: шаги продавца нажимает человек. false: их выполняет имитация. */
  isManual: boolean
}

export interface NewLine {
  clientName: string
  quantity: number
  unit: string
}

export function createOrder(number: number, payer: Payer, lines: NewLine[], at: string): Order {
  return {
    number,
    payer,
    stage: 'sent',
    items: lines.map((line, index) => ({
      id: index + 1,
      ...line,
      offer: null,
      notFound: false,
      approval: null,
      declined: null,
      delivery: 'none',
    })),
    invoices: [],
    history: [{ at, by: 'buyer', text: 'Заявка отправлена' }],
    isManual: false,
  }
}

export function hasOffer(item: Item): item is OfferedItem {
  return item.offer !== null
}

export function lineTotal(item: OfferedItem): number {
  return Math.round(item.offer.unitPriceKopecks * item.quantity)
}

/** Сумма только по строкам с предложением: у остальных цены нет. */
export function sumKopecks(items: Item[]): number {
  return items.filter(hasOffer).reduce((sum, item) => sum + lineTotal(item), 0)
}

/** Действующий счёт, в который входит строка. */
export function invoiceOf(order: Order, itemId: number): Invoice | undefined {
  return order.invoices.find((invoice) => invoice.status !== 'void' && invoice.itemIds.includes(itemId))
}

/** Строки, на которые уже можно выставить счёт. */
export function readyToInvoice(order: Order): OfferedItem[] {
  return order.items.filter(hasOffer).filter((item) => !invoiceOf(order, item.id))
}

/** Оплаченные строки, которые ещё не отгрузили. */
export function readyToShip(order: Order): OfferedItem[] {
  return order.items
    .filter(hasOffer)
    .filter((item) => item.delivery === 'none' && invoiceOf(order, item.id)?.status === 'paid')
}

/** Банк ещё не ответил. Пока это так, счёт нельзя менять и оплачивать второй раз. */
export function isProcessing(invoice: Invoice | undefined): boolean {
  return invoice?.status === 'awaiting' && invoice.payment?.status === 'processing'
}

export function canCancel(order: Order): boolean {
  const isMoneyInvolved = order.invoices.some((invoice) => invoice.status === 'paid' || isProcessing(invoice))
  return ['sent', 'checking', 'inWork'].includes(order.stage) && !isMoneyInvolved
}
