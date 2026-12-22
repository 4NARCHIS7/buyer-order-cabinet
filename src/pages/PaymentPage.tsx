import { ChevronLeft, CircleCheck, LoaderCircle } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { sellerName } from '../data/seller.ts'
import { formatMoney, withIds } from '../domain/format.ts'
import { isProcessing, type Invoice, type Order } from '../domain/order.ts'
import type { Cabinet } from '../useCabinet.ts'

interface Props {
  order: Order
  invoice: Invoice
  cabinet: Cabinet
}

/** Имитация оплаты. Что показать, решает состояние счёта, поэтому после перезагрузки экран остаётся верным. */
export function PaymentPage({ order, invoice, cabinet }: Props) {
  const orderLink = `#/orders/${order.number}`
  return (
    <div className="paymentPage">
      <div className="pageHead">
        <a className="back" href={orderLink}>
          <ChevronLeft aria-hidden />
          Заявка № {order.number}
        </a>
        <h1>Оплата счёта</h1>
      </div>
      <div role="status">
        {isProcessing(invoice) && (
          <Result icon={<LoaderCircle className="spin" aria-hidden />} title="Банк проводит платёж">
            <p>Это займёт несколько секунд. Страницу можно закрыть, ответ появится в заявке.</p>
          </Result>
        )}
        {invoice.status === 'paid' && (
          <Result icon={<CircleCheck aria-hidden />} title={`Счёт ${invoice.number} оплачен`}>
            <p>{formatMoney(invoice.totalKopecks)}. Продавец получил оплату и готовит отгрузку.</p>
            <a className="btn" href={orderLink}>
              Вернуться к заявке
            </a>
          </Result>
        )}
        {invoice.status === 'void' && (
          <Result title="Этот счёт больше не действует">
            <p>Платить по нему не нужно. Новый счёт появится в заявке.</p>
            <a className="btn" href={orderLink}>
              Вернуться к заявке
            </a>
          </Result>
        )}
        {invoice.status === 'awaiting' && invoice.payment?.status === 'failed' && (
          <p className="error">Банк отклонил платёж: на счёте не хватает денег. Деньги не списаны, оплату можно повторить.</p>
        )}
      </div>
      {invoice.status === 'awaiting' && !isProcessing(invoice) && <PaymentForm order={order} invoice={invoice} cabinet={cabinet} />}
    </div>
  )
}

function PaymentForm({ order, invoice, cabinet }: Props) {
  const [willFail, setWillFail] = useState(false)
  const pending = order.items.filter((item) => item.approval === 'pending' && invoice.itemIds.includes(item.id))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    cabinet.send(order, { type: 'pay', invoiceNumber: invoice.number, willFail })
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>К оплате</h2>
      <strong>{formatMoney(invoice.totalKopecks)}</strong>
      <dl className="facts">
        <div>
          <dt>Получатель</dt>
          <dd>{sellerName}</dd>
        </div>
        <div>
          <dt>Плательщик</dt>
          <dd>
            {order.payer.name}, ИНН {order.payer.inn}
          </dd>
        </div>
        <div>
          <dt>Назначение</dt>
          <dd>Оплата по счёту {invoice.number}</dd>
        </div>
      </dl>
      {pending.length > 0 && <p>Оплачивая счёт, вы соглашаетесь на замены: {withIds(pending.map(({ id }) => id), 'позиция', 'позиции')}.</p>}

      <fieldset>
        <legend>Это имитация, деньги не списываются</legend>
        <p>Настоящего банка здесь нет. Выберите, как он ответит:</p>
        <label>
          <input type="radio" name="answer" checked={!willFail} onChange={() => setWillFail(false)} />
          Проведёт платёж
        </label>
        <label>
          <input type="radio" name="answer" checked={willFail} onChange={() => setWillFail(true)} />
          Откажет, на счёте не хватает денег
        </label>
      </fieldset>

      <button className="btn" disabled={cabinet.busy}>
        Оплатить {formatMoney(invoice.totalKopecks)}
      </button>
    </form>
  )
}

function Result({ icon, title, children }: { icon?: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="card result">
      {icon}
      <h2>{title}</h2>
      {children}
    </section>
  )
}
