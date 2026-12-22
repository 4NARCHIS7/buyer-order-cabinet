// Учебная заявка № 853933. Данные берутся из order.json задания и не меняются.
import source from '../data/order.json' with { type: 'json' }
import { createOrder, type Item, type Offer, type Order, type Payer } from './order.ts'

const { name, inn, kpp, address, email } = source.payer
export const demoPayer: Payer = { name, inn, kpp, address, email }

// Отличий в order.json нет: они составлены вручную сравнением двух названий.
const differences: Record<number, string> = {
  1: 'ПВХ вместо НПВХ, не указано «для наружной канализации». Марку Sinikon и стенку ×3,2 добавил поставщик',
  2: 'ПВХ вместо НПВХ',
  8: 'Класс SN4 добавил поставщик',
}

/** Предложения из задания. Для десятой позиции предложения нет. */
export const demoOffers = new Map<number, Offer>()
for (const item of source.items) {
  if (item.supplierName === null || item.unitPriceKopecks === null) continue
  demoOffers.set(item.id, {
    supplierName: item.supplierName,
    sku: item.supplierSku,
    unitPriceKopecks: item.unitPriceKopecks,
    shippingEta: item.shippingEta,
    difference: differences[item.id] ?? null,
  })
}

/** Названия девяти товаров, для которых в задании есть цена. */
export const catalogue = [...demoOffers.values()].map(({ supplierName }) => supplierName)

/** Ищет цену в данных задания: по просьбе из учебной заявки или по точному названию товара. */
export function findOffer({ clientName, unit, declined }: Item): Offer | null {
  if (declined) return null
  const found = source.items.find((item) => item.unit === unit && [item.clientName, item.supplierName].includes(clientName))
  const offer = found && demoOffers.get(found.id)
  if (!offer) return null
  return clientName === offer.supplierName ? { ...offer, difference: null } : offer
}

/** Заявка в самом начале пути: только что отправлена. */
export function newDemoOrder(at: string): Order {
  const lines = source.items.map(({ clientName, quantity, unit }) => ({ clientName, quantity, unit }))
  return createOrder(Number(source.number), demoPayer, lines, at)
}

/** Заявка ровно в том состоянии, которое описано в задании: 9 из 10 подобраны, счёт ждёт оплаты. */
export function sourceOrder(): Order {
  const order = newDemoOrder('')
  const items = order.items.map((item) => {
    const offer = demoOffers.get(item.id) ?? null
    return { ...item, offer, approval: offer?.difference ? ('pending' as const) : null }
  })
  return {
    ...order,
    stage: 'inWork',
    items,
    invoices: [
      {
        number: source.invoice.number,
        itemIds: [...demoOffers.keys()],
        totalKopecks: source.totalKopecks,
        status: 'awaiting',
        filename: source.invoice.filename,
      },
    ],
    // Когда что произошло, в задании не сказано. История начинается с действий посетителя.
    history: [],
  }
}
