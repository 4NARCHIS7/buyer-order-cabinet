import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api/index.ts'
import type { Command } from './domain/commands.ts'
import type { Invoice, Order, Role } from './domain/order.ts'

export interface Cabinet {
  role: Role
  /** null: список ещё загружается. */
  orders: Order[] | null
  error: string | null
  busy: boolean
  /** Выполняет действие и обновляет заявки. Возвращает false, если не получилось. */
  run: (action: () => Promise<unknown>) => Promise<boolean>
  send: (order: Order, command: Command) => Promise<boolean>
  download: (order: Order, invoice: Invoice) => Promise<boolean>
}

/** Заявки для выбранной роли. Обновляются сами: ответ менеджера виден без перезагрузки страницы. */
export function useCabinet(role: Role): Cabinet {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isOffline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const lastRequest = useRef(0)

  const reload = useCallback(async () => {
    const request = ++lastRequest.current
    const loaded = await api.listOrders(role)
    setOffline(false)
    // Старый ответ не должен затереть более новый.
    if (request === lastRequest.current) setOrders(loaded)
  }, [role])

  useEffect(() => {
    const refresh = () => {
      if (document.hidden) return
      reload().catch(() => setOffline(true))
    }
    refresh()
    const timer = setInterval(refresh, 2000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [reload])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await reload()
      return true
    } catch (problem) {
      // TypeError бросает сам браузер, когда нет связи, и пишет его по-английски.
      setError(problem instanceof Error && !(problem instanceof TypeError) ? problem.message : 'Не получилось, попробуйте ещё раз')
      return false
    } finally {
      setBusy(false)
    }
  }

  return {
    role,
    orders,
    error: isOffline ? 'Нет связи с сервером, пробуем ещё раз' : error,
    busy,
    run,
    send: (order, command) => run(() => api.send(role, order.number, command)),
    download: (order, invoice) =>
      run(async () => {
        const link = document.createElement('a')
        link.href = await api.invoiceUrl(role, order, invoice)
        link.download = invoice.filename ?? `invoice-${invoice.number}.pdf`
        link.click()
      }),
  }
}
