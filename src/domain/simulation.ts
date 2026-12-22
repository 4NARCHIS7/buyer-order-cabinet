// Имитация банка и продавца: посетитель проходит весь путь один, остальные отвечают ему сами.
// Таймеров нет. При каждом чтении заявки смотрим, сколько прошло времени, и выполняем шаги, срок которых наступил.
import { applyCommand, type Command } from './commands.ts'
import { hasOffer, isProcessing, readyToInvoice, readyToShip, type Actor, type Order } from './order.ts'
import { findOffer } from './seed.ts'

/** Через сколько секунд после предыдущего события выполняется шаг. */
const DELAY = { bank: 4, check: 5, match: 6, invoice: 6, ship: 8, giveUp: 15 }

interface NextStep {
  by: Actor
  command: Command
  /** Событие, от которого считаем время. */
  since: string
  delay: number
}

export function simulate(order: Order, now: number): Order {
  let current = order
  for (let step = nextStep(current); step; step = nextStep(current)) {
    const time = Date.parse(step.since) + step.delay * 1000
    if (time > now) break
    // Шаг сделала имитация, а не человек, поэтому ручное ведение не включаем.
    current = { ...applyCommand(current, step.command, step.by, new Date(time).toISOString()), isManual: current.isManual }
  }
  return current
}

function nextStep(order: Order): NextStep | null {
  const invoice = order.invoices.find(isProcessing)
  if (invoice?.payment) {
    const { at, willFail } = invoice.payment
    const type = willFail ? 'paymentFailed' : 'paymentPassed'
    return { by: 'bank', command: { type, invoiceNumber: invoice.number }, since: at, delay: DELAY.bank }
  }

  const since = order.history.at(-1)?.at
  // В исходной заявке событий ещё нет: ждём первого действия покупателя.
  if (order.isManual || !since) return null
  const step = sellerStep(order)
  return step && { by: 'manager', since, ...step }
}

function sellerStep(order: Order): { command: Command; delay: number } | null {
  if (order.stage === 'sent') return { command: { type: 'startCheck' }, delay: DELAY.check }
  if (order.stage === 'checking') return { command: { type: 'startMatching' }, delay: DELAY.check }
  if (order.stage !== 'inWork') return null

  const searching = order.items.filter((item) => !item.offer && !item.notFound)
  const offers = searching.flatMap((item) => {
    const offer = findOffer(item)
    return offer ? [{ itemId: item.id, offer }] : []
  })
  if (offers.length > 0) return { command: { type: 'offer', offers }, delay: DELAY.match }
  if (readyToInvoice(order).length > 0) return { command: { type: 'issueInvoice' }, delay: DELAY.invoice }

  // Следующую часть отправляем, когда покупатель получил предыдущую.
  const isInTransit = order.items.some((item) => item.delivery === 'shipped')
  const toShip = readyToShip(order)
  if (toShip.length > 0 && !isInTransit) {
    const part = toShip.filter((item) => item.offer.shippingEta === toShip[0]?.offer.shippingEta)
    return { command: { type: 'ship', itemIds: part.map(({ id }) => id) }, delay: DELAY.ship }
  }

  // Цену незнакомому товару имитация не придумывает: сообщает «не нашли», когда остальное уже получено.
  const offered = order.items.filter(hasOffer)
  if (searching[0] && offered.length > 0 && offered.every((item) => item.delivery === 'received')) {
    return { command: { type: 'notFound', itemId: searching[0].id }, delay: DELAY.giveUp }
  }
  return null
}
