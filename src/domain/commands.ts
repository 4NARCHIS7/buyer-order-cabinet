// Правила пути заявки. Заявка меняется только здесь, одной командой за раз:
// сервер и демонстрация без сервера вызывают одну и ту же функцию applyCommand.
import { withIds } from './format.ts'
import {
  canCancel, hasOffer, invoiceOf, isProcessing, readyToInvoice, readyToShip, sumKopecks,
  type Actor, type Invoice, type Item, type Offer, type Order,
} from './order.ts'

export type Command =
  // Покупатель
  | { type: 'accept'; itemId: number }
  | { type: 'decline'; itemId: number; reason: string }
  | { type: 'pay'; invoiceNumber: string; willFail: boolean }
  | { type: 'confirmReceipt' }
  | { type: 'cancel' }
  // Менеджер
  | { type: 'startCheck' }
  | { type: 'startMatching' }
  | { type: 'offer'; offers: { itemId: number; offer: Offer }[] }
  | { type: 'notFound'; itemId: number }
  | { type: 'issueInvoice' }
  | { type: 'confirmPayment'; invoiceNumber: string }
  | { type: 'ship'; itemIds: number[] }
  | { type: 'setManual'; isManual: boolean }
  // Банк
  | { type: 'paymentPassed'; invoiceNumber: string }
  | { type: 'paymentFailed'; invoiceNumber: string }

/** Кто имеет право на команду. Сервер проверяет это до любых изменений. */
export const allowedRole: Record<Command['type'], Actor> = {
  accept: 'buyer',
  decline: 'buyer',
  pay: 'buyer',
  confirmReceipt: 'buyer',
  cancel: 'buyer',
  startCheck: 'manager',
  startMatching: 'manager',
  offer: 'manager',
  notFound: 'manager',
  issueInvoice: 'manager',
  confirmPayment: 'manager',
  ship: 'manager',
  setManual: 'manager',
  paymentPassed: 'bank',
  paymentFailed: 'bank',
}

/** Команда не подходит к текущему состоянию заявки. Текст показываем человеку. */
export class RuleError extends Error {}

export function applyCommand(order: Order, command: Command, role: Actor, at: string): Order {
  if (allowedRole[command.type] !== role) throw new RuleError('Это действие вам недоступно')
  // Менеджер сам нажал шаг, значит дальше заявку ведёт он, а не имитация.
  const isManual = order.isManual || role === 'manager'
  const { text, ...changes } = change(order, command, at)
  const next = { ...order, isManual, ...changes }
  const history = text ? [...order.history, { at, by: role, text }] : order.history
  return { ...next, stage: isFinished(next) ? 'done' : next.stage, history }
}

/** Что изменилось и строка для истории. Без строки действие в историю не попадает. */
type Change = Partial<Omit<Order, 'history'>> & { text?: string }

function change(order: Order, command: Command, at: string): Change {
  switch (command.type) {
    case 'startCheck':
      check(order.stage === 'sent', 'Заявку уже взяли в работу')
      return { stage: 'checking', text: 'Менеджер проверяет заявку' }

    case 'startMatching':
      check(order.stage === 'checking', 'Подбор начинается после проверки заявки')
      return { stage: 'inWork', text: 'Проверили заявку, начали подбор' }

    case 'offer': {
      let { items } = order
      for (const { itemId, offer } of command.offers) {
        const item = openItem(order, itemId)
        check(offer.supplierName.trim() !== '', 'Укажите товар')
        check(Number.isSafeInteger(offer.unitPriceKopecks) && offer.unitPriceKopecks > 0, 'Цена должна быть больше нуля')
        items = replace(items, { ...item, offer, notFound: false, approval: offer.difference ? 'pending' : null })
      }
      return { items, text: `Подобрали ${withIds(command.offers.map(({ itemId }) => itemId), 'позицию', 'позиции')}` }
    }

    case 'notFound': {
      const item = openItem(order, command.itemId)
      return {
        items: replace(order.items, { ...item, offer: null, notFound: true, approval: null }),
        text: `Позицию ${item.id} не нашли`,
      }
    }

    case 'issueInvoice': {
      check(order.stage === 'inWork', 'Счёт выставляют после подбора')
      const items = readyToInvoice(order)
      check(items.length > 0, 'Нет подобранных позиций без счёта')
      const number = `${order.number}-${order.invoices.length + 1}`
      const invoice = {
        number,
        itemIds: items.map((item) => item.id),
        totalKopecks: sumKopecks(items),
        status: 'awaiting' as const,
        filename: null,
      }
      return { invoices: [...order.invoices, invoice], text: `Выставили счёт ${number}` }
    }

    case 'accept': {
      const item = order.items.find((one) => one.id === command.itemId)
      check(order.stage === 'inWork' && item?.approval === 'pending', 'Эту замену согласовывать не нужно')
      return { items: replace(order.items, { ...item, approval: 'accepted' }), text: `Замена в позиции ${item.id} принята` }
    }

    case 'decline': {
      const item = order.items.filter(hasOffer).find((one) => one.id === command.itemId)
      check(order.stage === 'inWork' && item?.approval, 'Эту замену согласовывать не нужно')
      const invoice = invoiceOf(order, item.id)
      check(invoice?.status !== 'paid', 'Счёт с этой позицией уже оплачен')
      check(!isProcessing(invoice), 'Банк ещё проводит платёж по этому счёту')
      const declined = { supplierName: item.offer.supplierName, reason: command.reason.trim() }
      return {
        items: replace(order.items, { ...item, offer: null, approval: null, declined }),
        // Состав счёта изменился, поэтому платить по старому нельзя.
        invoices: order.invoices.map((one) => (one === invoice ? { ...one, status: 'void' as const } : one)),
        text: `Замена в позиции ${item.id} не подошла` + (invoice ? `, счёт ${invoice.number} больше не действует` : ''),
      }
    }

    case 'pay': {
      const invoice = awaitingInvoice(order, command.invoiceNumber)
      // Второе нажатие или вторая вкладка не создадут второй платёж.
      check(!isProcessing(invoice), 'Платёж по этому счёту уже отправлен в банк')
      const payment = { status: 'processing' as const, at, willFail: command.willFail }
      return { invoices: replaceInvoice(order, { ...invoice, payment }), text: `Платёж по счёту ${invoice.number} отправлен в банк` }
    }

    case 'confirmPayment': {
      const invoice = awaitingInvoice(order, command.invoiceNumber)
      check(!isProcessing(invoice), 'Банк ещё проводит платёж по этому счёту')
      return markPaid(order, invoice)
    }

    case 'paymentPassed': {
      const invoice = awaitingInvoice(order, command.invoiceNumber)
      check(isProcessing(invoice), 'Такого платежа нет')
      return markPaid(order, invoice)
    }

    case 'paymentFailed': {
      const invoice = awaitingInvoice(order, command.invoiceNumber)
      check(isProcessing(invoice) && invoice.payment, 'Такого платежа нет')
      const payment = { ...invoice.payment, status: 'failed' as const }
      return { invoices: replaceInvoice(order, { ...invoice, payment }), text: `Банк отклонил платёж по счёту ${invoice.number}` }
    }

    case 'setManual':
      return { isManual: command.isManual }

    case 'ship': {
      const ready = readyToShip(order).map((item) => item.id)
      check(command.itemIds.length > 0, 'Выберите позиции')
      check(command.itemIds.every((id) => ready.includes(id)), 'Отгрузить можно только оплаченные позиции')
      return {
        items: order.items.map((item) => (command.itemIds.includes(item.id) ? { ...item, delivery: 'shipped' as const } : item)),
        text: `Отгрузили ${withIds(command.itemIds, 'позицию', 'позиции')}`,
      }
    }

    case 'confirmReceipt': {
      const shipped = order.items.filter((item) => item.delivery === 'shipped')
      check(shipped.length > 0, 'Отгруженных позиций пока нет')
      const ids = shipped.map((item) => item.id)
      return {
        items: order.items.map((item) => (ids.includes(item.id) ? { ...item, delivery: 'received' as const } : item)),
        text: `Покупатель получил ${withIds(ids, 'позицию', 'позиции')}`,
      }
    }

    case 'cancel':
      check(canCancel(order), 'Заявку уже нельзя отменить')
      return {
        stage: 'cancelled',
        invoices: order.invoices.map((invoice) => ({ ...invoice, status: 'void' as const })),
        text: 'Покупатель отменил заявку',
      }
  }
}

/** Закрываем, когда по каждой строке есть исход: товар получен или его не нашли. */
function isFinished(order: Order): boolean {
  return order.stage === 'inWork' && order.items.every((item) => item.notFound || item.delivery === 'received')
}

/** Строка, которую ещё можно подбирать: она не в действующем счёте. */
function openItem(order: Order, id: number): Item {
  check(order.stage === 'inWork', 'Подбор сейчас не идёт')
  const item = order.items.find((one) => one.id === id)
  check(item, 'Такой позиции нет')
  check(!invoiceOf(order, id), 'Позиция уже в счёте')
  return item
}

function awaitingInvoice(order: Order, number: string): Invoice {
  const invoice = order.invoices.find((one) => one.number === number)
  check(invoice?.status === 'awaiting', 'Этот счёт не ждёт оплаты')
  return invoice
}

function markPaid(order: Order, invoice: Invoice): Change {
  return {
    invoices: replaceInvoice(order, { ...invoice, status: 'paid' }),
    // Оплата счёта означает согласие со всем, что в нём указано.
    items: order.items.map((item) =>
      item.approval === 'pending' && invoice.itemIds.includes(item.id) ? { ...item, approval: 'accepted' as const } : item,
    ),
    text: `Счёт ${invoice.number} оплачен`,
  }
}

function replaceInvoice(order: Order, invoice: Invoice): Invoice[] {
  return order.invoices.map((one) => (one.number === invoice.number ? invoice : one))
}

function replace(items: Item[], item: Item): Item[] {
  return items.map((one) => (one.id === item.id ? item : one))
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RuleError(message)
}
