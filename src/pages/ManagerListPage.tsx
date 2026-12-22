import { api } from '../api/index.ts'
import { Status } from '../components/OrderHead.tsx'
import type { Order } from '../domain/order.ts'
import type { Cabinet } from '../useCabinet.ts'
import { describeWork } from './ManagerOrderPage.tsx'
import { Thumbs } from './OrderListPage.tsx'

export function ManagerListPage({ orders, cabinet }: { orders: Order[]; cabinet: Cabinet }) {
  return (
    <>
      <h1>Заявки покупателей</h1>
      <ul className="orders">
        {orders.map((order) => {
          const { title, tone } = describeWork(order)
          return (
            <li key={order.number}>
              <a className="card orderCard" href={`#/manager/${order.number}`}>
                <div className="orderTop">
                  <b>Заявка № {order.number}</b>
                  <Status tone={tone}>{title}</Status>
                </div>
                <p>{order.payer.name}</p>
                <Thumbs order={order} />
              </a>
            </li>
          )
        })}
      </ul>
      <DemoReset cabinet={cabinet} />
    </>
  )
}

/** Только для показа прототипа: вернуть учебную заявку назад. */
export function DemoReset({ cabinet }: { cabinet: Cabinet }) {
  const reset = (point: 'source' | 'start') =>
    cabinet.run(async () => {
      await api.resetDemo(point)
      location.hash = '#/manager/853933'
    })
  return (
    <section className="card reset">
      <h2>Показать заявку № 853933 ещё раз</h2>
      <p>Все изменения в ней пропадут. Другие посетители вашу заявку не видят.</p>
      <div className="btns">
        <button className="btn quiet" disabled={cabinet.busy} onClick={() => reset('source')}>
          Как в задании
        </button>
        <button className="btn quiet" disabled={cabinet.busy} onClick={() => reset('start')}>
          С начала пути
        </button>
      </div>
    </section>
  )
}
