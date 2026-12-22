import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import source from '../data/order.json'
import { applyCommand, RuleError, type Command } from './commands.ts'
import { joinIds, onPositions, positions } from './format.ts'
import { hasOffer, lineTotal, sumKopecks, type Offer, type Order, type Role } from './order.ts'
import { demoOffers, newDemoOrder, sourceOrder } from './seed.ts'
import { amountChanges, describeAmount, describeOrder, describeSteps } from './view.ts'

const AT = '2026-12-22T10:00:00.000Z'
const run = (order: Order, role: Role, ...commands: Command[]) =>
  commands.reduce((current, command) => applyCommand(current, command, role, AT), order)
const manager = (order: Order, ...commands: Command[]) => run(order, 'manager', ...commands)
const buyer = (order: Order, ...commands: Command[]) => run(order, 'buyer', ...commands)
const item = (order: Order, id: number) => order.items.find((one) => one.id === id)!

const tenth: Offer = { supplierName: 'Проверочный товар', sku: null, unitPriceKopecks: 10_050, shippingEta: null, difference: null }
const pay: Command = { type: 'confirmPayment', invoiceNumber: 'DEMO-853933' }

describe('данные задания', () => {
  it('цена × количество = сумма в каждой строке, итог 131 786 ₽', () => {
    const order = sourceOrder()
    for (const one of order.items.filter(hasOffer)) {
      expect(lineTotal(one), `позиция ${one.id}`).toBe(source.items.find(({ id }) => id === one.id)!.lineTotalKopecks)
    }
    expect(sumKopecks(order.items)).toBe(13_178_600)
    expect(source.totalKopecks).toBe(13_178_600)
    expect(order.items.filter(hasOffer)).toHaveLength(source.processedCount)
    expect(item(order, 10).offer).toBeNull()
  })
})

describe('путь заявки', () => {
  it('проходит от отправки до получения', () => {
    let order = manager(newDemoOrder(AT), { type: 'startCheck' }, { type: 'startMatching' })
    order = manager(order, { type: 'offer', offers: [...demoOffers].map(([itemId, offer]) => ({ itemId, offer })) })
    order = manager(order, { type: 'issueInvoice' })
    expect(order.invoices).toMatchObject([{ number: '853933-1', totalKopecks: 13_178_600, status: 'awaiting' }])

    order = buyer(order, { type: 'accept', itemId: 1 }, { type: 'accept', itemId: 2 }, { type: 'accept', itemId: 8 })
    order = manager(order, { type: 'confirmPayment', invoiceNumber: '853933-1' }, { type: 'ship', itemIds: [1, 2, 3, 4, 5, 6, 7] })
    order = buyer(order, { type: 'confirmReceipt' })
    expect(order.stage).toBe('inWork')
    order = manager(order, { type: 'ship', itemIds: [8, 9] }, { type: 'notFound', itemId: 10 })
    order = buyer(order, { type: 'confirmReceipt' })
    expect(order.stage).toBe('done')
  })

  it('отказ от замены отменяет старый счёт и возвращает позицию в подбор', () => {
    let order = buyer(sourceOrder(), { type: 'decline', itemId: 1, reason: 'Нужна НПВХ' })
    expect(order.invoices[0]!.status).toBe('void')
    expect(item(order, 1)).toMatchObject({ offer: null, declined: { reason: 'Нужна НПВХ' } })
    expect(() => manager(order, pay)).toThrow(RuleError)
    order = manager(order, { type: 'issueInvoice' })
    expect(order.invoices[1]).toMatchObject({ itemIds: [2, 3, 4, 5, 6, 7, 8, 9], totalKopecks: 13_178_600 - 1_630_400 })
  })

  it('найденная десятая позиция получает отдельный счёт, первый не меняется', () => {
    const order = manager(sourceOrder(), pay, { type: 'offer', offers: [{ itemId: 10, offer: tenth }] }, { type: 'issueInvoice' })
    expect(order.invoices).toMatchObject([
      { number: 'DEMO-853933', status: 'paid', totalKopecks: 13_178_600 },
      { itemIds: [10], status: 'awaiting', totalKopecks: 40_200 },
    ])
  })

  it('отменить можно только до оплаты', () => {
    expect(buyer(sourceOrder(), { type: 'cancel' })).toMatchObject({ stage: 'cancelled', invoices: [{ status: 'void' }] })
    expect(() => buyer(manager(sourceOrder(), pay), { type: 'cancel' })).toThrow('нельзя отменить')
  })
})

describe('запреты', () => {
  it('роль не может выполнить чужую команду', () => {
    expect(() => buyer(sourceOrder(), pay)).toThrow('недоступно')
    expect(() => manager(sourceOrder(), { type: 'accept', itemId: 1 })).toThrow('недоступно')
  })

  it('нельзя перескочить этап', () => {
    expect(() => manager(newDemoOrder(AT), { type: 'issueInvoice' })).toThrow(RuleError)
    expect(() => manager(sourceOrder(), { type: 'ship', itemIds: [1] })).toThrow('оплаченные')
    expect(() => manager(sourceOrder(), { type: 'offer', offers: [{ itemId: 1, offer: tenth }] })).toThrow('уже в счёте')
    expect(() => manager(sourceOrder(), { type: 'offer', offers: [{ itemId: 10, offer: { ...tenth, unitPriceKopecks: 0 } }] })).toThrow('больше нуля')
    expect(() => manager(manager(sourceOrder(), pay), pay)).toThrow('не ждёт оплаты')
  })
})

describe('что видит покупатель', () => {
  it('в состоянии из задания: сумма, статус и почему итог может измениться', () => {
    const order = sourceOrder()
    expect(describeOrder(order)).toMatchObject({ title: 'Ждёт оплаты', tone: 'wait' })
    expect(describeAmount(order)).toEqual({ kopecks: 13_178_600, label: 'К оплате' })
    expect(describeSteps(order).map(({ progress }) => progress)).toEqual([1, 0.9, 0.5, 0, 0])
    expect(amountChanges(order).join(' ')).toContain('Если найдём, итог заявки вырастет')
  })

  it('без цен сумма не показывается, поэтому «0 ₽» не появится', () => {
    expect(describeAmount(newDemoOrder(AT))).toBeNull()
  })

  it('склонения и номера позиций', () => {
    expect([1, 2, 5, 11, 21].map(positions)).toEqual(['1 позиция', '2 позиции', '5 позиций', '11 позиций', '21 позиция'].map((text) => text.replace(' ', '\u00a0')))
    expect(onPositions(1)).toBe('1\u00a0позицию')
    expect(joinIds([1, 2, 3, 8, 10])).toBe('1-3, 8 и 10')
  })

  it('текст в index.html, который виден без скриптов, совпадает с данными задания', () => {
    const page = readFileSync('index.html', 'utf8')
    expect(page).toContain(`Заявка № ${source.number}`)
    expect(page).toContain(`Счёт ${source.invoice.number} на ${source.processedCount} из ${source.items.length} позиций`)
    expect(page).toContain((source.totalKopecks / 100).toLocaleString('ru-RU').replace(/\s/g, ' '))
  })
})
