import { useEffect, useState, type ReactNode } from 'react'
import { Shell } from './components/Shell.tsx'
import { CompanyPage } from './pages/CompanyPage.tsx'
import { DocumentsPage } from './pages/DocumentsPage.tsx'
import { ManagerListPage } from './pages/ManagerListPage.tsx'
import { ManagerOrderPage } from './pages/ManagerOrderPage.tsx'
import { NewOrderPage } from './pages/NewOrderPage.tsx'
import { OrderListPage } from './pages/OrderListPage.tsx'
import { OrderPage } from './pages/OrderPage.tsx'
import { PaymentPage } from './pages/PaymentPage.tsx'
import { useCabinet, type Cabinet } from './useCabinet.ts'

/** Без адреса после # открывается учебная заявка. */
const HOME = '#/orders/853933'

const titles: Record<string, string> = { new: 'Новая заявка', documents: 'Документы', company: 'Реквизиты', manager: 'Рабочее место менеджера' }

export function App() {
  const route = useRoute()
  const [, section, id, action, invoiceNumber] = route.split('/')
  const cabinet = useCabinet(section === 'manager' ? 'manager' : 'buyer')
  useEffect(() => {
    document.title = `${action === 'pay' ? 'Оплата счёта' : id ? `Заявка № ${id}` : (titles[section ?? ''] ?? 'Заявки')} · Учебный поставщик`
  }, [section, id, action])

  return (
    <Shell route={route} cabinet={cabinet}>
      {cabinet.orders === null ? <p className="lead">Загружаем заявки…</p> : action === 'pay' ? renderPayment(id, invoiceNumber, cabinet) : renderPage(section, id, cabinet)}
    </Shell>
  )
}

function renderPayment(id: string | undefined, invoiceNumber: string | undefined, cabinet: Cabinet): ReactNode {
  const order = cabinet.orders?.find(({ number }) => String(number) === id)
  const invoice = order?.invoices.find(({ number }) => number === invoiceNumber)
  if (order && invoice) return <PaymentPage order={order} invoice={invoice} cabinet={cabinet} />
  return (
    <>
      <h1>Такого счёта нет</h1>
      <a className="btn quiet again" href="#/documents">
        Ко всем счетам
      </a>
    </>
  )
}

function renderPage(section: string | undefined, id: string | undefined, cabinet: Cabinet): ReactNode {
  const orders = cabinet.orders ?? []
  const order = orders.find(({ number }) => String(number) === id)
  if (id && !order) {
    return (
      <>
        <h1>Такой заявки нет</h1>
        <a className="btn quiet again" href={section === 'manager' ? '#/manager' : '#/orders'}>
          Ко всем заявкам
        </a>
      </>
    )
  }

  switch (section) {
    case 'manager':
      return order ? <ManagerOrderPage key={order.number} order={order} cabinet={cabinet} /> : <ManagerListPage orders={orders} cabinet={cabinet} />
    case 'new':
      return <NewOrderPage cabinet={cabinet} />
    case 'documents':
      return <DocumentsPage orders={orders} cabinet={cabinet} />
    case 'company':
      return <CompanyPage />
    default:
      return order ? <OrderPage key={order.number} order={order} cabinet={cabinet} /> : <OrderListPage orders={orders} />
  }
}

function useRoute(): string {
  const [route, setRoute] = useState(location.hash || HOME)
  useEffect(() => {
    const update = () => {
      setRoute(location.hash || HOME)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return route
}
