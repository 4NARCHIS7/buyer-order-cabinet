// Переводит состояние заявки на язык покупателя: заголовок, сумма, ход работы и что от него нужно.
import { onPositions, withIds } from './format.ts'
import { hasOffer, isProcessing, readyToInvoice, readyToShip, sumKopecks, type Invoice, type Item, type Order } from './order.ts'

const ids = (items: Item[]) => items.map((item) => item.id)

/** Все нужные срезы заявки в одном месте, чтобы экраны не считали их по-разному. */
export function sliceOrder(order: Order) {
  const { items, invoices } = order
  return {
    offered: items.filter(hasOffer),
    searching: items.filter((item) => !item.offer && !item.notFound),
    notFound: items.filter((item) => item.notFound),
    pending: items.filter((item) => item.approval === 'pending'),
    toInvoice: readyToInvoice(order),
    toShip: readyToShip(order),
    shipped: items.filter((item) => item.delivery === 'shipped'),
    received: items.filter((item) => item.delivery === 'received'),
    awaiting: invoices.filter((invoice) => invoice.status === 'awaiting'),
    paid: invoices.filter((invoice) => invoice.status === 'paid'),
    voided: invoices.filter((invoice) => invoice.status === 'void'),
  }
}

/** Тон отметки статуса: ждём покупателя, работаем мы, всё готово, заявка отменена. */
export type Tone = 'wait' | 'work' | 'done' | 'off'

export function describeOrder(order: Order): { title: string; tone: Tone; now: string; next: string } {
  if (order.stage === 'sent') {
    return { title: 'Отправлена', tone: 'work', now: 'Менеджер увидит заявку и возьмёт её в работу.', next: 'Сверим названия и количество, потом подберём товары.' }
  }
  if (order.stage === 'checking') {
    return { title: 'На проверке', tone: 'work', now: 'Сверяем названия и количество.', next: 'Подберём товары и пришлём цены.' }
  }
  if (order.stage === 'cancelled') {
    return { title: 'Отменена', tone: 'off', now: 'Платить по ней ничего не нужно.', next: '' }
  }

  const { offered, searching, notFound, toInvoice, toShip, shipped, awaiting, paid, voided } = sliceOrder(order)
  if (order.stage === 'done') {
    if (offered.length === 0) return { title: 'Закрыта', tone: 'off', now: 'Товаров по этой заявке не нашлось.', next: '' }
    const missing = notFound.length > 0 ? ` Не нашли ${withIds(ids(notFound), 'позицию', 'позиции')}.` : ''
    return { title: 'Выполнена', tone: 'done', now: `Вы получили ${onPositions(offered.length)}.${missing}`, next: '' }
  }

  const laterBill = `Если найдём ${withIds(ids(searching), 'позицию', 'позиции')}, пришлём отдельный счёт.`
  if (awaiting.length > 0) {
    const processing = awaiting.find(isProcessing)
    if (processing) return { title: 'Платёж в банке', tone: 'work', now: `Банк проводит платёж по счёту ${processing.number}.`, next: 'Ответ появится здесь.' }
    if (awaiting.some((invoice) => invoice.payment)) {
      return { title: 'Оплата не прошла', tone: 'wait', now: 'Банк отклонил платёж, деньги не списаны.', next: 'Счёт действует, оплату можно повторить.' }
    }
    const billed = awaiting.flatMap((invoice) => invoice.itemIds)
    if (paid.length > 0) {
      const earlier =
        shipped.length > 0 ? `Отгрузили ${withIds(ids(shipped), 'позицию', 'позиции')}` : toShip.length > 0 ? `Собираем ${withIds(ids(toShip), 'позицию', 'позиции')}` : 'Остальное вы уже получили'
      return { title: 'Ждёт оплаты', tone: 'wait', now: `Пришёл ещё один счёт, за ${withIds(billed, 'позицию', 'позиции')}.`, next: `${earlier}, это уже оплачено.` }
    }
    const parts = new Set(offered.filter((item) => billed.includes(item.id)).map((item) => item.offer.shippingEta)).size
    return {
      title: 'Ждёт оплаты',
      tone: 'wait',
      now: `Счёт выставлен на ${onPositions(billed.length)} из ${order.items.length}. Можно оплатить сейчас.`,
      next: `После оплаты отгрузим ${onPositions(billed.length)}${parts === 2 ? ' двумя частями' : parts > 2 ? ' частями' : ''}.`,
    }
  }
  if (toInvoice.length > 0) {
    if (voided.length > 0 && paid.length === 0) {
      return { title: 'Готовим новый счёт', tone: 'work', now: 'Прежний счёт больше не действует, платить по нему не нужно.', next: 'Новый счёт появится здесь.' }
    }
    if (searching.length === 0) return { title: 'Готовим счёт', tone: 'work', now: `Подобрали ${onPositions(offered.length)}.`, next: 'Счёт появится здесь.' }
  }
  if (shipped.length > 0) {
    const rest = toShip.length > 0 ? `Потом отгрузим ${withIds(ids(toShip), 'позицию', 'позиции')}.` : searching.length > 0 ? laterBill : 'Подтвердите получение, и мы закроем заявку.'
    return { title: 'В пути', tone: 'wait', now: `Отгрузили ${withIds(ids(shipped), 'позицию', 'позиции')}.`, next: rest }
  }
  if (toShip.length > 0) return { title: 'Готовим к отгрузке', tone: 'work', now: `Деньги получили, собираем ${withIds(ids(toShip), 'позицию', 'позиции')}.`, next: 'Когда отгрузим, отметим это здесь.' }
  if (paid.length > 0) return { title: 'Ищем остальное', tone: 'work', now: 'Всё оплаченное вы получили.', next: laterBill }
  return { title: 'Подбираем товары', tone: 'work', now: offered.length > 0 ? `Подобрали ${onPositions(offered.length)} из ${order.items.length}.` : 'Ищем товары по вашему списку.', next: 'Когда закончим подбор, выставим счёт.' }
}

export interface Step {
  name: string
  note: string
  /** Насколько этап пройден, от 0 до 1. Подбор может быть пройден на 9 из 10, пока уже идёт оплата. */
  progress: number
  isCurrent: boolean
}

/** Пять этапов заявки для шкалы вверху страницы. */
export function describeSteps(order: Order): Step[] {
  const { items, stage } = order
  const { offered, searching, toInvoice, toShip, shipped, received, awaiting, paid } = sliceOrder(order)
  const started = stage === 'inWork' || stage === 'done'
  const sent = shipped.length + received.length
  const paidCount = sent + toShip.length
  const share = (part: number, whole: number) => (whole === 0 ? 0 : part / whole)
  const isPaid = paid.length > 0 && awaiting.length + toInvoice.length === 0

  return [
    {
      name: 'Заявка',
      note: started ? 'Проверена' : stage === 'checking' ? 'Проверяем' : 'Отправлена',
      progress: started ? 1 : stage === 'checking' ? 0.6 : 0.3,
      isCurrent: !started,
    },
    {
      name: 'Подбор',
      note: started ? `${offered.length} из ${items.length}` : 'После проверки',
      progress: started ? share(items.length - searching.length, items.length) : 0,
      isCurrent: started && offered.length === 0 && searching.length > 0,
    },
    {
      name: 'Оплата',
      note: awaiting.some(isProcessing) ? 'Проверяет банк' : awaiting.length > 0 ? 'Ждём\u00a0вас' : toInvoice.length > 0 ? 'Готовим счёт' : isPaid ? 'Оплачено' : 'После подбора',
      progress: isPaid ? 1 : awaiting.some(isProcessing) ? 0.8 : awaiting.length > 0 ? 0.5 : toInvoice.length > 0 ? 0.2 : 0,
      isCurrent: awaiting.length + toInvoice.length > 0,
    },
    {
      name: 'Отгрузка',
      note: paidCount > 0 ? `${sent} из ${paidCount}` : 'После оплаты',
      progress: share(sent, paidCount),
      isCurrent: toShip.length > 0 && awaiting.length + toInvoice.length === 0,
    },
    {
      name: 'Получение',
      note: received.length > 0 ? `${received.length} из ${paidCount}` : shipped.length > 0 ? 'В пути' : 'После отгрузки',
      progress: share(received.length, paidCount),
      isCurrent: shipped.length > 0 && toShip.length + awaiting.length + toInvoice.length === 0,
    },
  ]
}

/** Сумма для списка и карточки оплаты. null: цен ещё нет, поэтому и показывать нечего. */
export function describeAmount(order: Order): { kopecks: number; label: string } | null {
  const { offered, awaiting, paid } = sliceOrder(order)
  if (order.stage === 'cancelled' || offered.length === 0) return null
  if (awaiting.length > 0) return { kopecks: sumInvoices(awaiting), label: 'К оплате' }
  if (paid.length > 0) return { kopecks: sumInvoices(paid), label: 'Оплачено' }
  return { kopecks: sumKopecks(offered), label: 'Предварительно' }
}

export function sumInvoices(invoices: Invoice[]): number {
  return invoices.reduce((sum, invoice) => sum + invoice.totalKopecks, 0)
}

/** Почему итог может измениться. Пустой список: сумма окончательная. */
export function amountChanges(order: Order): string[] {
  const { offered, searching, pending, paid } = sliceOrder(order)
  if (order.stage !== 'inWork' || offered.length === 0) return []
  const reasons: string[] = []
  if (searching.length > 0) {
    const what = withIds(ids(searching), 'позицию', 'позиции')
    const result = paid.length > 0 ? 'пришлём отдельный счёт' : 'итог заявки вырастет'
    reasons.push(`Ещё подбираем ${what}. В эту сумму ${searching.length === 1 ? 'она не входит' : 'они не входят'}. Если найдём, ${result}.`)
  }
  if (pending.length > 0) reasons.push('Если откажетесь от замены, итог станет меньше.')
  return reasons
}

export interface ItemGroup {
  title: string
  items: ReturnType<typeof sliceOrder>['offered']
}

/** Подобранные строки по порядку выдачи: что уже получено, что в пути, что отгрузят по срокам. */
export function groupItems(order: Order): ItemGroup[] {
  const groups = new Map<string, ItemGroup>()
  for (const item of sliceOrder(order).offered) {
    const eta = item.offer.shippingEta
    const title =
      order.stage === 'cancelled' ? 'Успели подобрать' : item.delivery === 'received' ? 'Получено' : item.delivery === 'shipped' ? 'В пути' : eta ? `Отгрузка: ${eta}` : 'Срок отгрузки уточним'
    const group = groups.get(title) ?? { title, items: [] }
    group.items.push(item)
    groups.set(title, group)
  }
  return [...groups.values()]
}

export interface NamePart {
  text: string
  isDifferent: boolean
}

const WORDS = /×\d+(?:,\d+)?|[\p{L}\p{N}/°-]+|[^\p{L}\p{N}/°×-]+|./gu

/** Делит название на части и отмечает слова, о которых говорит пояснение менеджера. */
export function splitName(name: string, difference: string): NamePart[] {
  const mentioned = new Set(difference.match(WORDS)?.filter((word) => /[\p{L}\p{N}]/u.test(word)))
  const words = name.match(WORDS) ?? []
  const parts: NamePart[] = []
  words.forEach((text, index) => {
    // Пробел между двумя отмеченными словами тоже отмечаем, чтобы пометка была сплошной.
    const isGap = text === ' ' && mentioned.has(words[index - 1] ?? '') && mentioned.has(words[index + 1] ?? '')
    const isDifferent = isGap || mentioned.has(text)
    const last = parts.at(-1)
    if (last?.isDifferent === isDifferent) last.text += text
    else parts.push({ text, isDifferent })
  })
  return parts
}
