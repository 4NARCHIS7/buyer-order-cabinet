import { describe, expect, it } from 'vitest'
import { applyCommand, type Command } from './commands.ts'
import { createOrder, type Order } from './order.ts'
import { catalogue, demoPayer, newDemoOrder, sourceOrder } from './seed.ts'
import { simulate } from './simulation.ts'
import { describeOrder } from './view.ts'

const START = Date.parse('2026-12-22T10:00:00.000Z')
const at = (seconds: number) => new Date(START + seconds * 1000).toISOString()
const after = (order: Order, seconds: number) => simulate(order, START + seconds * 1000)
const buyer = (order: Order, command: Command, seconds: number) => applyCommand(order, command, 'buyer', at(seconds))
const pay = (invoiceNumber: string, willFail = false): Command => ({ type: 'pay', invoiceNumber, willFail })

describe('банк', () => {
  it('проводит платёж через несколько секунд, повторно оплатить нельзя', () => {
    const order = buyer(sourceOrder(), pay('DEMO-853933'), 0)
    expect(describeOrder(after(order, 1)).title).toBe('Платёж в банке')
    expect(() => buyer(order, pay('DEMO-853933'), 1)).toThrow('уже отправлен')
    expect(() => buyer(order, { type: 'decline', itemId: 1, reason: '' }, 1)).toThrow('Банк ещё проводит')
    expect(() => buyer(order, { type: 'cancel' }, 1)).toThrow('нельзя отменить')
    const paid = after(order, 5)
    expect(paid.invoices[0]!.status).toBe('paid')
    expect(() => buyer(paid, pay('DEMO-853933'), 5)).toThrow('не ждёт оплаты')
  })

  it('после отказа счёт действует и его можно оплатить снова', () => {
    const failed = after(buyer(sourceOrder(), pay('DEMO-853933', true), 0), 5)
    expect(failed.invoices[0]).toMatchObject({ status: 'awaiting', payment: { status: 'failed' } })
    expect(describeOrder(failed).title).toBe('Оплата не прошла')
    expect(after(buyer(failed, pay('DEMO-853933'), 60), 65).invoices[0]!.status).toBe('paid')
  })
})

describe('продавец', () => {
  it('проводит заявку от отправки до получения, покупатель только платит и подтверждает', () => {
    let order = after(newDemoOrder(at(0)), 60)
    expect(order.invoices).toMatchObject([{ totalKopecks: 13_178_600, status: 'awaiting' }])
    order = after(buyer(order, pay(order.invoices[0]!.number), 60), 120)
    expect(describeOrder(order).title).toBe('В пути')
    order = after(buyer(order, { type: 'confirmReceipt' }, 120), 180)
    order = after(buyer(order, { type: 'confirmReceipt' }, 180), 240)
    expect(order.stage).toBe('done')
    expect(order.items.filter((item) => item.notFound).map(({ id }) => id)).toEqual([10])
  })

  it('исходную заявку не трогает, пока покупатель ничего не сделал', () => {
    const order = sourceOrder()
    expect(simulate(order, Date.now())).toBe(order)
  })

  it('останавливается, когда шаг нажал менеджер', () => {
    const order = applyCommand(newDemoOrder(at(0)), { type: 'startCheck' }, 'manager', at(1))
    expect(after(order, 600)).toBe(order)
    expect(after(applyCommand(order, { type: 'setManual', isManual: false }, 'manager', at(2)), 600).invoices).toHaveLength(1)
  })

  it('знает цены только товаров из задания, незнакомому цену не придумывает', () => {
    const lines = [catalogue[0]!, 'Кабель силовой'].map((clientName) => ({ clientName, quantity: 2, unit: 'шт.' }))
    const order = after(createOrder(853934, demoPayer, lines, at(0)), 600)
    expect(order.items.map(({ offer, notFound }) => [offer?.difference, notFound])).toEqual([[null, false], [undefined, false]])
    expect(order.invoices).toMatchObject([{ itemIds: [1] }])
  })
})
