import type { Order } from '../domain/order.ts'

const format = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export function History({ order }: { order: Order }) {
  if (order.history.length === 0) return null
  return (
    <section className="card history">
      <h2>История</h2>
      <ol>
        {[...order.history].reverse().map(({ at, text }, index) => (
          <li key={order.history.length - index}>
            {text}
            <small>{format.format(new Date(at))}</small>
          </li>
        ))}
      </ol>
    </section>
  )
}
