// Проверка тел запросов: что угодно, кроме описанного здесь, сервер не примет.
import type { Command } from '../src/domain/commands.ts'

const text = (maxLength: number) => ({ type: 'string', minLength: 1, maxLength })
const optionalText = (maxLength: number) => ({ type: ['string', 'null'], maxLength })
const id = { type: 'integer', minimum: 1 }

function object(properties: Record<string, object>) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false }
}

/** Ответы банка создаёт только имитация, через API их не прислать. */
type PublicCommand = Exclude<Command['type'], 'paymentPassed' | 'paymentFailed'>

const fields: Record<PublicCommand, Record<string, object>> = {
  accept: { itemId: id },
  decline: { itemId: id, reason: { type: 'string', maxLength: 300 } },
  pay: { invoiceNumber: text(40), willFail: { type: 'boolean' } },
  confirmReceipt: {},
  cancel: {},
  startCheck: {},
  startMatching: {},
  offer: {
    offers: {
      type: 'array',
      minItems: 1,
      maxItems: 50,
      items: object({
        itemId: id,
        offer: object({
          supplierName: text(200),
          sku: optionalText(60),
          unitPriceKopecks: { type: 'integer', minimum: 1, maximum: 1_000_000_000 },
          shippingEta: optionalText(100),
          difference: optionalText(300),
        }),
      }),
    },
  },
  notFound: { itemId: id },
  issueInvoice: {},
  confirmPayment: { invoiceNumber: text(40) },
  ship: { itemIds: { type: 'array', items: id, minItems: 1, maxItems: 50, uniqueItems: true } },
  setManual: { isManual: { type: 'boolean' } },
}

export const commandSchema = {
  type: 'object',
  required: ['type'],
  discriminator: { propertyName: 'type' },
  oneOf: Object.entries(fields).map(([type, properties]) => object({ type: { const: type }, ...properties })),
}

export const newOrderSchema = object({
  lines: {
    type: 'array',
    minItems: 1,
    maxItems: 50,
    items: object({ clientName: text(200), quantity: { type: 'number', minimum: 0.01, maximum: 1_000_000 }, unit: text(20) }),
  },
})
