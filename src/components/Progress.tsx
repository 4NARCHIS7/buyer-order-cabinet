import { ClipboardCheck, CreditCard, PackageCheck, PackageSearch, Truck, type LucideIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Order } from '../domain/order.ts'
import { describeOrder, describeSteps, type Step } from '../domain/view.ts'

const icons: LucideIcon[] = [ClipboardCheck, PackageSearch, CreditCard, Truck, PackageCheck]

const stepState = ({ progress, isCurrent }: Step) => (progress === 1 ? 'full' : isCurrent ? 'current' : progress > 0 ? 'part' : 'empty')
const fill = ({ progress }: Step) => ({ '--progress': progress }) as CSSProperties

/** Шкала из пяти этапов. Каждый отрезок закрашен настолько, насколько этап пройден. */
export function Progress({ order }: { order: Order }) {
  const { now, next } = describeOrder(order)
  return (
    <section className="card progress">
      <h2>Ход заявки</h2>
      <ol className="scale">
        {describeSteps(order).map((step, index) => {
          const Icon = icons[index]!
          return (
            <li key={step.name} className={stepState(step)} aria-current={step.isCurrent ? 'step' : undefined} style={fill(step)}>
              <Icon aria-hidden />
              <b>{step.name}</b>
              <span>{step.note}</span>
            </li>
          )
        })}
      </ol>
      <p>
        {now} <span>{next}</span>
      </p>
    </section>
  )
}

/** Та же шкала без подписей, для списка заявок. */
export function MiniProgress({ order }: { order: Order }) {
  return (
    <span className="scale mini" aria-hidden>
      {describeSteps(order).map((step) => (
        <i key={step.name} className={stepState(step)} style={fill(step)} />
      ))}
    </span>
  )
}
