import { Status } from '../components/OrderHead.tsx'
import { ProductImage } from '../components/ProductImage.tsx'
import { MiniProgress } from '../components/Progress.tsx'
import { formatMoney, positions } from '../domain/format.ts'
import type { Order } from '../domain/order.ts'
import { describeAmount, describeOrder } from '../domain/view.ts'

export function OrderListPage({ orders }: { orders: Order[] }) {
  return (
    <>
      <h1>Заявки</h1>
      <ul className="orders">
        {orders.map((order) => {
          const { title, tone, now } = describeOrder(order)
          const amount = describeAmount(order)
          return (
            <li key={order.number}>
              <a className="card orderCard" href={`#/orders/${order.number}`}>
                <div className="orderTop">
                  <b>Заявка № {order.number}</b>
                  <Status tone={tone}>{title}</Status>
                  {amount && (
                    <span className="rowSum">
                      <b>{formatMoney(amount.kopecks)}</b>
                      <small>{amount.label}</small>
                    </span>
                  )}
                </div>
                {order.stage !== 'cancelled' && <MiniProgress order={order} />}
                <p>{now}</p>
                <Thumbs order={order} />
              </a>
            </li>
          )
        })}
      </ul>
    </>
  )
}

const SHOWN = 6

export function Thumbs({ order }: { order: Order }) {
  const more = order.items.length - SHOWN
  return (
    <span className="thumbs">
      {order.items.slice(-SHOWN).map((item) => (
        <ProductImage key={item.id} name={item.clientName} />
      ))}
      <small>{more > 0 ? `и ещё ${more}` : positions(order.items.length)}</small>
    </span>
  )
}
