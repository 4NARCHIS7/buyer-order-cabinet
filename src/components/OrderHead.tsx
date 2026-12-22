import { ChevronLeft } from 'lucide-react'
import type { Order } from '../domain/order.ts'
import type { Tone } from '../domain/view.ts'

export function OrderHead({ order, back, status, tone }: { order: Order; back: string; status: string; tone: Tone }) {
  return (
    <div className="pageHead">
      <a className="back" href={back}>
        <ChevronLeft aria-hidden />
        Все заявки
      </a>
      <h1>Заявка № {order.number}</h1>
      <div role="status">
        <Status tone={tone}>{status}</Status>
      </div>
    </div>
  )
}

export function Status({ tone, children }: { tone: Tone; children: string }) {
  return <span className={`status ${tone}`}>{children}</span>
}
