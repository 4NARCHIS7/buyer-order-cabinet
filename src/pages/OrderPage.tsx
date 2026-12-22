import { ChevronRight, CreditCard, Download, PackageCheck } from 'lucide-react'
import { useState } from 'react'
import { Decision } from '../components/Decision.tsx'
import { History } from '../components/History.tsx'
import { ItemList } from '../components/ItemList.tsx'
import { OrderHead } from '../components/OrderHead.tsx'
import { ProductImage } from '../components/ProductImage.tsx'
import { Progress } from '../components/Progress.tsx'
import { formatMoney, onPositions, withIds } from '../domain/format.ts'
import { canCancel, isProcessing, sumKopecks, type Invoice, type Order } from '../domain/order.ts'
import { amountChanges, describeOrder, sliceOrder, sumInvoices } from '../domain/view.ts'
import { focusItem } from '../focus.ts'
import type { Cabinet } from '../useCabinet.ts'

interface Props {
  order: Order
  cabinet: Cabinet
}

export function OrderPage({ order, cabinet }: Props) {
  const { title, tone } = describeOrder(order)
  return (
    <>
      <OrderHead order={order} back="#/orders" status={title} tone={tone} />
      <div className="columns">
        <div className="wideColumn">
          {order.stage === 'cancelled' ? <Cancelled order={order} /> : <Progress order={order} />}
          <ItemList
            order={order}
            renderOffered={(item) => <Decision order={order} item={item} cabinet={cabinet} />}
            renderOpen={(item) => order.stage === 'inWork' && <small>{item.notFound ? 'Платить за неё не нужно' : 'Цены пока нет, в счёт не входит'}</small>}
          />
        </div>
        <div className="narrowColumn">
          <Receipt order={order} cabinet={cabinet} />
          <Payment order={order} cabinet={cabinet} />
          <Differences order={order} />
          <section className="card payer">
            <h2>Плательщик</h2>
            <b>{order.payer.name}</b>
            <p>
              ИНН {order.payer.inn}
              <br />
              КПП {order.payer.kpp}
            </p>
            <p>
              {order.payer.address}
              <br />
              {order.payer.email}
            </p>
          </section>
          <History order={order} />
          {canCancel(order) && <CancelOrder order={order} cabinet={cabinet} />}
        </div>
      </div>
    </>
  )
}

/** Сумма и счёт. Главное действие страницы, пока заявка не оплачена. */
function Payment({ order, cabinet }: Props) {
  const { offered, awaiting, paid, voided } = sliceOrder(order)
  if (order.stage === 'cancelled' || (order.stage === 'done' && offered.length === 0)) return null
  const changes = amountChanges(order)

  return (
    <section className="card payment">
      {awaiting.length > 0 && <Bill title="К оплате" invoices={awaiting} order={order} cabinet={cabinet} />}
      {paid.length > 0 && <Bill title="Оплачено" invoices={paid} order={order} cabinet={cabinet} />}
      {awaiting.length + paid.length === 0 && (
        <div className="bill">
          <h2>{offered.length > 0 ? 'Предварительно' : 'Счёт'}</h2>
          {offered.length > 0 && <Amount kopecks={sumKopecks(offered)} />}
          <p>{voided.length > 0 ? 'Прежний счёт отменён, готовим новый.' : 'Счёт выставим, когда подберём товары.'}</p>
        </div>
      )}
      {changes.length > 0 && (
        <ul className="changes">
          {changes.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Bill({ title, invoices, order, cabinet }: Props & { title: string; invoices: Invoice[] }) {
  return (
    <div className="bill">
      <h2>{title}</h2>
      <Amount kopecks={sumInvoices(invoices)} />
      {invoices.map((invoice) => (
        <div key={invoice.number}>
          <p>
            Счёт {invoice.number} на {onPositions(invoice.itemIds.length)}
          </p>
          {invoice.status === 'awaiting' && (
            <a className="btn" href={`#/orders/${order.number}/pay/${invoice.number}`}>
              <CreditCard aria-hidden />
              {isProcessing(invoice) ? 'Платёж в банке' : invoice.payment ? 'Повторить оплату' : 'Оплатить'}
            </a>
          )}
          <button className="btn quiet" disabled={cabinet.busy} onClick={() => cabinet.download(order, invoice)}>
            <Download aria-hidden />
            Скачать счёт
          </button>
        </div>
      ))}
    </div>
  )
}

function Amount({ kopecks }: { kopecks: number }) {
  const text = formatMoney(kopecks)
  return <strong className={text.length > 13 ? 'long' : undefined}>{text}</strong>
}

/** Замены, на которые покупатель ещё не ответил. Нажатие ведёт к товару. */
function Differences({ order }: { order: Order }) {
  const { pending, awaiting } = sliceOrder(order)
  if (order.stage !== 'inWork' || pending.length === 0) return null

  return (
    <section className="card differences">
      <h2>{awaiting.length > 0 ? 'Проверьте перед оплатой' : 'Проверьте замены'}</h2>
      <p>Эти товары отличаются от того, что вы просили.</p>
      <ul>
        {pending.map((item) => (
          <li key={item.id}>
            <button onClick={() => focusItem(item.id)}>
              <ProductImage name={item.clientName} />
              <b>Позиция {item.id}</b>
              <ChevronRight aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {awaiting.length > 0 && <p>Если оплатите счёт сразу, будем считать, что они подходят.</p>}
    </section>
  )
}

function Cancelled({ order }: { order: Order }) {
  return (
    <section className="card">
      <h2>Вы отменили заявку</h2>
      <p className="lead">{describeOrder(order).now}</p>
      <a className="btn quiet again" href="#/new">
        Создать новую
      </a>
    </section>
  )
}

function Receipt({ order, cabinet }: Props) {
  const { shipped } = sliceOrder(order)
  if (shipped.length === 0) return null
  const ids = shipped.map((item) => item.id)
  return (
    <section className="card receipt">
      <h2>Товар приехал?</h2>
      <p>Проверьте {withIds(ids, 'позицию', 'позиции')} и подтвердите получение.</p>
      <button className="btn" disabled={cabinet.busy} onClick={() => cabinet.send(order, { type: 'confirmReceipt' })}>
        <PackageCheck aria-hidden />
        Всё получили
      </button>
    </section>
  )
}

function CancelOrder({ order, cabinet }: Props) {
  const [asking, setAsking] = useState(false)
  const cancel = async () => {
    await cabinet.send(order, { type: 'cancel' })
    document.querySelector<HTMLElement>('.back')?.focus()
  }
  if (!asking) {
    return (
      <button className="link cancel" onClick={() => setAsking(true)}>
        Отменить заявку
      </button>
    )
  }
  return (
    <section className="card cancel">
      <h2>Отменить заявку?</h2>
      <p>Вернуть её будет нельзя, счёт перестанет действовать.</p>
      <div className="btns">
        <button className="btn" disabled={cabinet.busy} onClick={cancel}>
          Да, отменить
        </button>
        <button className="btn quiet" onClick={() => setAsking(false)}>
          Оставить
        </button>
      </div>
    </section>
  )
}
