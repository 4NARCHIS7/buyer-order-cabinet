import { ArrowLeftRight, Boxes, Building2, ClipboardList, FileText, Plus, RotateCcw } from 'lucide-react'
import type { ReactNode } from 'react'
import { api } from '../api/index.ts'
import { demoPayer } from '../domain/seed.ts'
import type { Cabinet } from '../useCabinet.ts'

const buyerSections = [
  { href: '#/orders', name: 'Заявки', Icon: ClipboardList },
  { href: '#/documents', name: 'Документы', Icon: FileText },
  { href: '#/company', name: 'Реквизиты', Icon: Building2 },
]
const managerSections = [{ href: '#/manager', name: 'Заявки', Icon: ClipboardList }]

interface Props {
  route: string
  cabinet: Cabinet
  children: ReactNode
}

/** Каркас кабинета: слева меню, на телефоне оно внизу экрана. */
export function Shell({ route, cabinet, children }: Props) {
  const isManager = cabinet.role === 'manager'
  const orderNumber = Number(route.split('/')[2]) || null
  const current = route.startsWith('#/new') ? '#/orders' : route
  const otherSide = `${isManager ? '#/orders' : '#/manager'}${orderNumber ? `/${orderNumber}` : ''}`
  const startAgain = () =>
    cabinet.run(async () => {
      await api.resetDemo('start')
      location.hash = '#/orders/853933'
    })

  return (
    <div className="shell">
      <header className={isManager ? 'side managerSide' : 'side'}>
        <a className="brand" href={isManager ? '#/manager' : '#/orders'}>
          <Boxes aria-hidden />
          <span>
            <b>Учебный поставщик</b>
            {isManager ? 'Рабочее место менеджера' : 'Кабинет покупателя'}
          </span>
        </a>
        {!isManager && (
          <a className="btn quiet newLink" href="#/new">
            <Plus aria-hidden />
            <span>Новая заявка</span>
          </a>
        )}
        <nav aria-label="Разделы">
          {(isManager ? managerSections : buyerSections).map(({ href, name, Icon }) => (
            <a key={href} href={href} aria-current={current.startsWith(href) ? 'page' : undefined}>
              <Icon aria-hidden />
              {name}
            </a>
          ))}
        </nav>
        {!isManager && (
          <a className="account" href="#/company">
            <span className="avatar" aria-hidden>
              УП
            </span>
            <span>
              <b>{demoPayer.name}</b>
              ИНН {demoPayer.inn}
            </span>
          </a>
        )}
      </header>

      <main>
        {cabinet.error && (
          <p className="error" role="alert">
            {cabinet.error}
          </p>
        )}
        {children}
        <footer>
          <p>Учебный прототип: организации и счета вымышлены, банк и продавец имитируются, картинки товаров условные.</p>
          {!isManager && (
            <button className="link" disabled={cabinet.busy} onClick={startAgain}>
              <RotateCcw aria-hidden />
              Пройти путь с начала
            </button>
          )}
          <a href={otherSide}>
            <ArrowLeftRight aria-hidden />
            {isManager ? 'Вернуться в кабинет покупателя' : 'Открыть рабочее место менеджера'}
          </a>
        </footer>
      </main>
    </div>
  )
}
