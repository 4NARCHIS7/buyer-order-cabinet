import { useState, type FormEvent } from 'react'
import { History } from '../components/History.tsx'
import { ItemList } from '../components/ItemList.tsx'
import { OrderHead } from '../components/OrderHead.tsx'
import { formatMoney, withIds } from '../domain/format.ts'
import { hasOffer, invoiceOf, isProcessing, sumKopecks, type Item, type Offer, type Order } from '../domain/order.ts'
import { findOffer } from '../domain/seed.ts'
import { groupItems, sliceOrder, type Tone } from '../domain/view.ts'
import type { Cabinet } from '../useCabinet.ts'
import { DemoReset } from './ManagerListPage.tsx'

interface Props {
  order: Order
  cabinet: Cabinet
}

/** Что сейчас происходит с заявкой, глазами менеджера. */
export function describeWork(order: Order): { title: string; tone: Tone } {
  if (order.stage === 'sent') return { title: 'Новая', tone: 'wait' }
  if (order.stage === 'checking') return { title: 'Проверяем', tone: 'wait' }
  if (order.stage === 'done') return order.items.some(hasOffer) ? { title: 'Выполнена', tone: 'done' } : { title: 'Закрыта', tone: 'off' }
  if (order.stage === 'cancelled') return { title: 'Отменена', tone: 'off' }
  const { searching, toInvoice, toShip, awaiting, shipped } = sliceOrder(order)
  if (toInvoice.length > 0) return { title: 'Выставить счёт', tone: 'wait' }
  if (toShip.length > 0) return { title: 'Отгрузить', tone: 'wait' }
  if (awaiting.length > 0) return { title: 'Ждём деньги', tone: 'work' }
  if (searching.length > 0) return { title: 'Подобрать товары', tone: 'wait' }
  return shipped.length > 0 ? { title: 'Ждём покупателя', tone: 'work' } : { title: 'В работе', tone: 'work' }
}

export function ManagerOrderPage({ order, cabinet }: Props) {
  const { title, tone } = describeWork(order)
  const isOpen = order.stage === 'inWork'
  return (
    <>
      <OrderHead order={order} back="#/manager" status={title} tone={tone} />
      <div className="columns">
        <div className="wideColumn">
          <ItemList
            order={order}
            renderOffered={(item) => (
              <>
                {item.offer.difference && (
                  <p className="decided">
                    {item.approval === 'accepted' ? 'Покупатель принял замену. ' : 'Покупатель ещё не ответил по замене. '}
                    {item.offer.difference}.
                  </p>
                )}
                {isOpen && !invoiceOf(order, item.id) && <OfferForm order={order} item={item} cabinet={cabinet} />}
              </>
            )}
            renderOpen={(item) => isOpen && <OfferForm order={order} item={item} cabinet={cabinet} />}
          />
        </div>
        <div className="narrowColumn">
          <Steps order={order} cabinet={cabinet} />
          {order.stage !== 'done' && order.stage !== 'cancelled' && <Simulation order={order} cabinet={cabinet} />}
          <section className="card payer">
            <h2>Покупатель</h2>
            <b>{order.payer.name}</b>
            <p>ИНН {order.payer.inn}</p>
            <p>{order.payer.email}</p>
          </section>
          <History order={order} />
          {order.number === 853933 && <DemoReset cabinet={cabinet} />}
        </div>
      </div>
    </>
  )
}

/** Кто выполняет шаги продавца: имитация или человек на этом экране. */
function Simulation({ order, cabinet }: Props) {
  const { isManual } = order
  return (
    <section className="card reset">
      <h2>{isManual ? 'Вы ведёте заявку вручную' : 'Заявка идёт сама'}</h2>
      <p>
        {isManual
          ? 'Шаги продавца ждут ваших кнопок.'
          : 'Имитация проверяет заявку, подбирает товары, выставляет счёт и отгружает. Нажмите любой шаг, и дальше решать будете вы.'}
      </p>
      <div className="btns">
        <button className="btn quiet" disabled={cabinet.busy} onClick={() => cabinet.send(order, { type: 'setManual', isManual: !isManual })}>
          {isManual ? 'Пусть идёт сама' : 'Вести вручную'}
        </button>
      </div>
    </section>
  )
}

/** Кнопки следующего шага. Появляются только те, которые сейчас разрешены правилами. */
function Steps({ order, cabinet }: Props) {
  const { searching, toInvoice, toShip, awaiting, pending } = sliceOrder(order)
  const isOpen = order.stage === 'inWork'
  const known = searching.flatMap((item) => {
    const offer = findOffer(item)
    return offer ? [{ itemId: item.id, offer }] : []
  })
  const waiting = groupItems(order)
    .map(({ title, items }) => ({ title, items: items.filter((item) => toShip.includes(item)) }))
    .filter(({ items }) => items.length > 0)

  return (
    <section className="card nextStep">
      <h2>Следующий шаг</h2>
      <ul className="steps">
        {order.stage === 'sent' && (
          <Step text="Покупатель прислал новую заявку" button="Взять в проверку" cabinet={cabinet} onClick={() => cabinet.send(order, { type: 'startCheck' })} />
        )}
        {order.stage === 'checking' && (
          <Step text="Сверьте названия и количество" button="Начать подбор" cabinet={cabinet} onClick={() => cabinet.send(order, { type: 'startMatching' })} />
        )}
        {isOpen && toInvoice.length > 0 && (
          <Step
            text={`Подобраны ${withIds(toInvoice.map(({ id }) => id), 'позиция', 'позиции')} на ${formatMoney(sumKopecks(toInvoice))}`}
            button="Выставить счёт"
            cabinet={cabinet}
            onClick={() => cabinet.send(order, { type: 'issueInvoice' })}
          />
        )}
        {awaiting.filter(isProcessing).map((invoice) => (
          <li key={invoice.number}>Банк проводит платёж по счёту {invoice.number}</li>
        ))}
        {awaiting.filter((invoice) => !isProcessing(invoice)).map((invoice) => (
          <Step
            key={invoice.number}
            text={`Счёт ${invoice.number} на ${formatMoney(invoice.totalKopecks)} ждёт оплаты`}
            hint={pending.some(({ id }) => invoice.itemIds.includes(id)) ? 'Покупатель ещё не ответил по заменам. Оплата означает согласие' : undefined}
            button="Деньги пришли"
            cabinet={cabinet}
            onClick={() => cabinet.send(order, { type: 'confirmPayment', invoiceNumber: invoice.number })}
          />
        ))}
        {waiting.map(({ title, items }) => {
          const itemIds = items.map(({ id }) => id)
          return (
            <Step
              key={title}
              text={`Оплачены ${withIds(itemIds, 'позиция', 'позиции')}`}
              hint={title}
              button="Отгрузить"
              cabinet={cabinet}
              onClick={() => cabinet.send(order, { type: 'ship', itemIds })}
            />
          )
        })}
        {isOpen && known.length > 0 && (
          <Step
            text={`В данных задания есть товары для ${known.length} из ${order.items.length} позиций`}
            button="Подставить их"
            cabinet={cabinet}
            onClick={() => cabinet.send(order, { type: 'offer', offers: known })}
          />
        )}
        {isOpen && searching.length > 0 && <li>Подберите товар или отметьте, что его нет: {withIds(searching.map(({ id }) => id), 'позиция', 'позиции')}</li>}
        {isOpen && searching.length + toInvoice.length + awaiting.length + toShip.length === 0 && <li>Ждём, пока покупатель подтвердит получение</li>}
        {(order.stage === 'done' || order.stage === 'cancelled') && <li>По этой заявке делать больше нечего</li>}
      </ul>
    </section>
  )
}

function Step({ text, hint, button, cabinet, onClick }: { text: string; hint?: string; button: string; cabinet: Cabinet; onClick: () => void }) {
  return (
    <li>
      <span>
        {text}
        {hint && <small>{hint}</small>}
      </span>
      <button className="btn" disabled={cabinet.busy} onClick={onClick}>
        {button}
      </button>
    </li>
  )
}

function OfferForm({ order, item, cabinet }: Props & { item: Item }) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <div className="btns itemActions">
        <button className="btn quiet" onClick={() => setOpen(true)}>
          {item.offer ? 'Изменить' : 'Подобрать'}
        </button>
        {!item.offer && !item.notFound && (
          <button className="btn quiet" disabled={cabinet.busy} onClick={() => cabinet.send(order, { type: 'notFound', itemId: item.id })}>
            Не нашли
          </button>
        )}
      </div>
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const offer: Offer = {
      supplierName: text('supplierName'),
      sku: text('sku') || null,
      unitPriceKopecks: Math.round(Number(text('price')) * 100),
      shippingEta: text('shippingEta') || null,
      difference: text('difference').replace(/\.$/, '') || null,
    }
    if (await cabinet.send(order, { type: 'offer', offers: [{ itemId: item.id, offer }] })) setOpen(false)
  }

  const { offer } = item
  return (
    <form className="offerForm" onSubmit={submit}>
      <label className="wide">
        Товар
        <input name="supplierName" required maxLength={200} pattern=".*\S.*" defaultValue={offer?.supplierName} autoFocus />
      </label>
      <label>
        Артикул
        <input name="sku" maxLength={60} defaultValue={offer?.sku ?? ''} />
      </label>
      <label>
        Цена за единицу, ₽
        <input name="price" required type="number" inputMode="decimal" min={0.01} max={10000000} step={0.01} defaultValue={offer ? offer.unitPriceKopecks / 100 : ''} />
      </label>
      <label>
        Срок отгрузки
        <input name="shippingEta" maxLength={100} placeholder="2-3 рабочих дня после оплаты" defaultValue={offer?.shippingEta ?? ''} />
      </label>
      <label className="wide">
        Чем отличается от просьбы. Если ничем, оставьте пустым
        <input name="difference" maxLength={300} defaultValue={offer?.difference ?? ''} />
      </label>
      <div className="btns wide">
        <button className="btn" disabled={cabinet.busy}>
          Предложить
        </button>
        <button type="button" className="btn quiet" onClick={() => setOpen(false)}>
          Закрыть
        </button>
      </div>
    </form>
  )
}
