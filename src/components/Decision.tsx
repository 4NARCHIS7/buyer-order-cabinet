import { ArrowLeftRight, Check } from 'lucide-react'
import { useState } from 'react'
import type { Command } from '../domain/commands.ts'
import { invoiceOf, type OfferedItem, type Order } from '../domain/order.ts'
import { focusItem } from '../focus.ts'
import type { Cabinet } from '../useCabinet.ts'

/** Решение покупателя по замене: принять или вернуть позицию в подбор. До оплаты его можно изменить. */
export function Decision({ order, item, cabinet }: { order: Order; item: OfferedItem; cabinet: Cabinet }) {
  const [refusing, setRefusing] = useState(false)
  const [reason, setReason] = useState('')
  const { difference } = item.offer
  const invoice = invoiceOf(order, item.id)
  const isOpen = order.stage === 'inWork' && invoice?.status !== 'paid'
  if (!difference || order.stage === 'cancelled') return null

  const position = <span className="srOnly"> позиция {item.id}</span>
  const send = async (command: Command) => {
    await cabinet.send(order, command)
    focusItem(item.id)
  }

  if (refusing && isOpen) {
    return (
      <form
        className="decision"
        onSubmit={(event) => {
          event.preventDefault()
          send({ type: 'decline', itemId: item.id, reason })
        }}
      >
        <label>
          Что не подошло? Можно не заполнять
          <input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} autoFocus />
        </label>
        <p>
          Поищем другой вариант.
          {invoice && ` Счёт ${invoice.number} перестанет действовать${invoice.itemIds.length > 1 ? ', выставим новый без этой позиции' : ''}.`}
        </p>
        <div className="btns">
          <button className="btn" disabled={cabinet.busy}>
            Вернуть в подбор
          </button>
          <button
            type="button"
            className="btn quiet"
            onClick={() => {
              setRefusing(false)
              focusItem(item.id)
            }}
          >
            Не менять
          </button>
        </div>
      </form>
    )
  }

  if (item.approval === 'accepted') {
    return (
      <div className="decided">
        <Check aria-hidden />
        <p>
          <b>Замена принята. </b>
          {difference}.
        </p>
        {isOpen && (
          <button className="link" onClick={() => setRefusing(true)}>
            Передумали?{position}
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="decision">
      <p>
        <ArrowLeftRight aria-hidden />
        <span>{difference}.</span>
      </p>
      <div className="btns">
        <button className="btn soft" disabled={cabinet.busy} onClick={() => send({ type: 'accept', itemId: item.id })}>
          Подходит{position}
        </button>
        <button className="btn quiet" onClick={() => setRefusing(true)}>
          Не подходит{position}
        </button>
      </div>
    </div>
  )
}
