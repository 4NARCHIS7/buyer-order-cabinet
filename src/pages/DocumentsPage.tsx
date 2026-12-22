import { Download } from 'lucide-react'
import { Status } from '../components/OrderHead.tsx'
import { formatMoney } from '../domain/format.ts'
import type { Invoice, Order } from '../domain/order.ts'
import type { Tone } from '../domain/view.ts'
import type { Cabinet } from '../useCabinet.ts'

const statuses: Record<Invoice['status'], { text: string; tone: Tone }> = {
  awaiting: { text: 'Ждёт оплаты', tone: 'wait' },
  paid: { text: 'Оплачен', tone: 'done' },
  void: { text: 'Не действует', tone: 'off' },
}

export function DocumentsPage({ orders, cabinet }: { orders: Order[]; cabinet: Cabinet }) {
  const documents = orders.flatMap((order) => [...order.invoices].reverse().map((invoice) => ({ order, invoice })))
  return (
    <>
      <h1>Документы</h1>
      {documents.length === 0 && <p className="lead">Счета появятся здесь, когда менеджер их выставит.</p>}
      {documents.length > 0 && (
        <ul className="card list documents">
          {documents.map(({ order, invoice }) => (
            <li key={invoice.number} className={invoice.status === 'void' ? 'row void' : 'row'}>
              <b>Счёт {invoice.number}</b>
              <a href={`#/orders/${order.number}`}>Заявка № {order.number}</a>
              <Status tone={statuses[invoice.status].tone}>{statuses[invoice.status].text}</Status>
              <span className="rowSum">
                <b>{formatMoney(invoice.totalKopecks)}</b>
              </span>
              {invoice.status !== 'void' && (
                <button className="btn quiet" disabled={cabinet.busy} onClick={() => cabinet.download(order, invoice)}>
                  <Download aria-hidden />
                  Скачать<span className="srOnly"> счёт {invoice.number}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
