import { Plus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api/index.ts'
import { catalogue, demoPayer } from '../domain/seed.ts'
import type { Cabinet } from '../useCabinet.ts'

const MAX_LINES = 50
const DRAFT = 'buyer-cabinet-draft'

interface Line {
  key: number
  clientName: string
  quantity: string
  unit: string
}

const emptyLine = (key: number): Line => ({ key, clientName: '', quantity: '', unit: 'шт.' })
/** Метры и килограммы бывают дробными, штуки и упаковки нет. */
const step = (unit: string) => (unit === 'м' || unit === 'кг' ? 0.01 : 1)

function readDraft(): Line[] {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT) ?? '')
  } catch {
    return [emptyLine(1)]
  }
}

export function NewOrderPage({ cabinet }: { cabinet: Cabinet }) {
  const [lines, setLines] = useState(readDraft)
  // Черновик переживает переход в другой раздел и перезагрузку страницы.
  useEffect(() => sessionStorage.setItem(DRAFT, JSON.stringify(lines)), [lines])

  const change = (key: number, field: 'clientName' | 'quantity' | 'unit', value: string) =>
    setLines(lines.map((line) => (line.key === key ? { ...line, [field]: value } : line)))

  async function submit(event: FormEvent) {
    event.preventDefault()
    const ready = lines.map(({ clientName, quantity, unit }) => ({ clientName: clientName.trim(), quantity: Number(quantity), unit }))
    await cabinet.run(async () => {
      const order = await api.createOrder(ready)
      setLines([emptyLine(1)])
      location.hash = `#/orders/${order.number}`
    })
  }

  return (
    <form className="newOrder" onSubmit={submit}>
      <h1>Новая заявка</h1>
      <p className="lead">Напишите, что нужно, своими словами. Менеджер подберёт товары и пришлёт цены.</p>
      <datalist id="catalogue">
        {catalogue.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <div className="card">
        <ol>
          {lines.map((line, index) => (
            <li key={line.key}>
              <label>
                Товар {index + 1}
                <input required list="catalogue" maxLength={200} pattern=".*\S.*" value={line.clientName} autoFocus={index > 0 && line.clientName === ''} onChange={(event) => change(line.key, 'clientName', event.target.value)} />
              </label>
              <label>
                Количество
                <input required type="number" inputMode="decimal" min={step(line.unit)} max={1000000} step={step(line.unit)} value={line.quantity} onChange={(event) => change(line.key, 'quantity', event.target.value)} />
              </label>
              <label>
                Единица
                <select value={line.unit} onChange={(event) => change(line.key, 'unit', event.target.value)}>
                  {['шт.', 'м', 'кг', 'уп.'].map((unit) => (
                    <option key={unit}>{unit}</option>
                  ))}
                </select>
              </label>
              {lines.length > 1 && (
                <button type="button" className="link" onClick={() => setLines(lines.filter(({ key }) => key !== line.key))}>
                  Убрать<span className="srOnly"> товар {index + 1}</span>
                </button>
              )}
            </li>
          ))}
        </ol>
        {lines.length < MAX_LINES && (
          <button type="button" className="btn quiet" onClick={() => setLines([...lines, emptyLine(Math.max(...lines.map(({ key }) => key)) + 1)])}>
            <Plus aria-hidden />
            Добавить товар
          </button>
        )}
      </div>

      <p>
        Плательщик: {demoPayer.name}, ИНН {demoPayer.inn}, КПП&nbsp;{demoPayer.kpp}
      </p>
      <button className="btn" disabled={cabinet.busy}>
        Отправить заявку
      </button>
    </form>
  )
}
