import { Truck } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatMoney, formatQuantity, onPositions } from '../domain/format.ts'
import { lineTotal, sumKopecks, type Item, type OfferedItem, type Order } from '../domain/order.ts'
import { groupItems, sliceOrder, splitName } from '../domain/view.ts'
import { ProductImage } from './ProductImage.tsx'

interface Props {
  order: Order
  /** Что показать под подобранным товаром: решение покупателя или действия менеджера. */
  renderOffered: (item: OfferedItem) => ReactNode
  /** Что показать под товаром, которого ещё нет. */
  renderOpen: (item: Item) => ReactNode
}

/** Все товары заявки: сначала подобранные по срокам отгрузки, потом те, которых ещё нет. */
export function ItemList({ order, renderOffered, renderOpen }: Props) {
  const { offered, searching, notFound } = sliceOrder(order)
  return (
    <section className="card items">
      <h2>
        Товары <span className="counter">{order.items.length}</span>
      </h2>

      {groupItems(order).map(({ title, items }) => (
        <div key={title}>
          <h3>
            <Truck aria-hidden />
            {title}
          </h3>
          <ul>
            {items.map((item) => (
              <li key={item.id} id={`p${item.id}`} className="item" tabIndex={-1}>
                <ProductImage name={item.offer.supplierName} />
                <div className="itemName">
                  <small>
                    Позиция {item.id}
                    {item.offer.sku && ` · ${item.offer.sku}`}
                  </small>
                  <dl>
                    <dt>Просили</dt>
                    <dd>
                      <Name name={item.clientName} difference={item.offer.difference} />
                    </dd>
                    <dt>Предлагаем</dt>
                    <dd className="offered">
                      <Name name={item.offer.supplierName} difference={item.offer.difference} />
                    </dd>
                  </dl>
                </div>
                <div className="itemPrice">
                  <b>{formatMoney(lineTotal(item))}</b>
                  <span>
                    {formatQuantity(item.quantity, item.unit)} × {formatMoney(item.offer.unitPriceKopecks)}
                  </span>
                </div>
                {renderOffered(item)}
              </li>
            ))}
          </ul>
        </div>
      ))}

      {offered.length > 0 && order.stage !== 'cancelled' && (
        <p className="total">
          <span>Итого за {onPositions(offered.length)}</span>
          <b>{formatMoney(sumKopecks(offered))}</b>
        </p>
      )}

      <OpenItems title={order.stage === 'inWork' ? 'Ещё подбираем' : 'Без предложения'} items={searching} renderOpen={renderOpen} />
      <OpenItems title="Не нашли" items={notFound} renderOpen={renderOpen} />
    </section>
  )
}

function OpenItems({ title, items, renderOpen }: { title: string; items: Item[]; renderOpen: Props['renderOpen'] }) {
  if (items.length === 0) return null
  return (
    <div className="openItems">
      <h3>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item.id} id={`p${item.id}`} className="item" tabIndex={-1}>
            <ProductImage name={item.clientName} />
            <div className="itemName">
              <small>
                Позиция {item.id} · {formatQuantity(item.quantity, item.unit)}
              </small>
              <b>
                <Name name={item.clientName} difference={null} />
              </b>
              {item.declined && (
                <small>
                  Не подошло: {item.declined.supplierName}
                  {item.declined.reason && `. ${item.declined.reason}`}
                </small>
              )}
              {renderOpen(item)}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Название товара. Слова, которые отличаются от просьбы, подсвечены. */
function Name({ name, difference }: { name: string; difference: string | null }) {
  return splitName(name, difference ?? '').map(({ text, isDifferent }, index) => {
    // «3 м» и «3000 мм» не разрываются переносом строки.
    const solid = text.replace(/(\d) (?=м)/g, '$1\u00a0')
    return isDifferent ? <mark key={index}>{solid}</mark> : solid
  })
}
