// PDF для счетов, которые появились уже в кабинете. Счёт из задания отдаётся готовым файлом.
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { formatMoney, formatQuantity } from './format.ts'
import { hasOffer, lineTotal, type Invoice, type Order } from './order.ts'

export interface Fonts {
  regular: ArrayBuffer | Uint8Array
  bold: ArrayBuffer | Uint8Array
}

const PAGE = { width: 595, height: 842, margin: 48 }
const LEFT = PAGE.margin
const RIGHT = PAGE.width - PAGE.margin
/** Правые края числовых колонок. */
const COLUMN = { quantity: 400, price: 474, sum: RIGHT - 8 }

const ink = rgb(0.09, 0.11, 0.17)
const navy = rgb(0.08, 0.18, 0.38)
const soft = rgb(0.38, 0.42, 0.5)
const line = rgb(0.85, 0.88, 0.92)
const headFill = rgb(0.91, 0.94, 0.98)
const warnFill = rgb(1, 0.95, 0.8)

export async function renderInvoice(order: Order, invoice: Invoice, sellerName: string, fonts: Fonts): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const regular = await pdf.embedFont(fonts.regular, { subset: true })
  const bold = await pdf.embedFont(fonts.bold, { subset: true })
  let page: PDFPage = pdf.addPage([PAGE.width, PAGE.height])
  let y = PAGE.height - PAGE.margin - 14

  const write = (text: string, x: number, { size = 10, font = regular, color = ink } = {}) => page.drawText(clean(text), { x, y, size, font, color })
  const writeRight = (text: string, right: number, style: { size?: number; font?: PDFFont } = {}) =>
    write(text, right - (style.font ?? regular).widthOfTextAtSize(clean(text), style.size ?? 10), style)
  const fill = (height: number, color: typeof ink) => page.drawRectangle({ x: LEFT, y: y - (height - 8) / 2, width: RIGHT - LEFT, height, color })
  const rule = (at: number) => page.drawLine({ start: { x: LEFT, y: at }, end: { x: RIGHT, y: at }, thickness: 0.75, color: line })

  const tableHead = () => {
    fill(24, headFill)
    write('№', LEFT + 8, { font: bold })
    write('Товар', LEFT + 32, { font: bold })
    writeRight('Количество', COLUMN.quantity, { font: bold })
    writeRight('Цена', COLUMN.price, { font: bold })
    writeRight('Сумма', COLUMN.sum, { font: bold })
    y -= 30
  }
  const newPage = () => {
    page = pdf.addPage([PAGE.width, PAGE.height])
    y = PAGE.height - PAGE.margin
  }

  write(`Учебный счёт ${invoice.number}`, LEFT, { size: 22, font: bold, color: navy })
  y -= 20
  write(`По заявке № ${order.number}`, LEFT, { color: soft })
  y -= 32
  fill(26, warnFill)
  write('ВЫМЫШЛЕННЫЕ ДАННЫЕ. НЕ ДЛЯ РЕАЛЬНЫХ ПЛАТЕЖЕЙ.', LEFT + 10, { font: bold })

  const { payer } = order
  y -= 34
  for (const [name, value] of [
    ['Поставщик', sellerName],
    ['Плательщик', payer.name],
    ['ИНН / КПП', `${payer.inn} / ${payer.kpp}`],
    ['Адрес', payer.address],
  ] as const) {
    write(name, LEFT, { color: soft })
    for (const part of wrap(value, regular, 10, RIGHT - LEFT - 90)) {
      write(part, LEFT + 90)
      y -= 17
    }
  }

  y -= 20
  tableHead()
  for (const item of order.items.filter(hasOffer).filter(({ id }) => invoice.itemIds.includes(id))) {
    const lines = wrap(item.offer.supplierName, regular, 10, 262)
    if (y - lines.length * 13 < PAGE.margin) {
      newPage()
      tableHead()
    }
    write(String(item.id), LEFT + 8, { color: soft })
    writeRight(formatQuantity(item.quantity, item.unit), COLUMN.quantity)
    writeRight(formatMoney(item.offer.unitPriceKopecks), COLUMN.price)
    writeRight(formatMoney(lineTotal(item)), COLUMN.sum)
    for (const part of lines) {
      write(part, LEFT + 32)
      y -= 13
    }
    rule(y + 4)
    y -= 12
  }

  if (y - 60 < PAGE.margin) newPage()
  y -= 14
  write('Итого к оплате', LEFT + 8, { size: 12 })
  writeRight(formatMoney(invoice.totalKopecks), COLUMN.sum, { size: 18, font: bold })
  y -= 30
  write('Счёт сформирован в учебном кабинете покупателя.', LEFT + 8, { size: 9, color: soft })
  return pdf.save()
}

/** В шрифте нет узкого неразрывного пробела, который ставит форматирование денег. */
function clean(text: string): string {
  return text.replace(/[\u00a0\u202f]/g, ' ')
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines = ['']
  // Число и единица остаются на одной строке: «2000 мм».
  for (const word of clean(text).split(/\s+(?!мм?$)/)) {
    const longer = `${lines.at(-1)} ${word}`.trim()
    if (font.widthOfTextAtSize(longer, size) <= width || lines.at(-1) === '') lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}
