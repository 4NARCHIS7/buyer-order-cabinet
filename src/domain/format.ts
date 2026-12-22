// Деньги хранятся целым числом копеек и делятся на 100 только здесь, при выводе.
export function formatMoney(kopecks: number): string {
  const digits = kopecks % 100 === 0 ? 0 : 2
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(kopecks / 100)
}

// \u00a0 это неразрывный пробел: при переносе строки число не оторвётся от слова.

/** formatQuantity(2.5, 'м') «2,5 м» */
export function formatQuantity(quantity: number, unit: string): string {
  return `${quantity.toLocaleString('ru-RU')}\u00a0${unit}`
}

/** Счёт позиций: «1 позиция», «2 позиции», «9 позиций». */
export function positions(count: number): string {
  return decline(count, 'позиция')
}

/** То же после глагола или предлога «на», «за»: «отгрузим 1 позицию», «счёт на 9 позиций». */
export function onPositions(count: number): string {
  return decline(count, 'позицию')
}

function decline(count: number, one: string): string {
  const lastTwo = count % 100
  const last = count % 10
  const isTeen = lastTwo >= 11 && lastTwo <= 14
  const word = isTeen || last === 0 || last > 4 ? 'позиций' : last === 1 ? one : 'позиции'
  return `${count}\u00a0${word}`
}

/** Номера по-русски, подряд идущие сворачиваются: [1, 2, 3, 8, 10] «1-3, 8 и 10». */
export function joinIds(ids: number[]): string {
  const runs: number[][] = []
  for (const id of [...ids].sort((a, b) => a - b)) {
    const run = runs.at(-1)
    if (run?.at(-1) === id - 1) run.push(id)
    else runs.push([id])
  }
  const parts = runs.flatMap((run) => (run.length > 2 ? [`${run[0]}-${run.at(-1)}`] : run.map(String)))
  return new Intl.ListFormat('ru').format(parts)
}

/** withIds([10]) «позиция 10», withIds([1, 2]) «позиции 1 и 2» */
export function withIds(ids: number[], one: string, many: string): string {
  return `${ids.length === 1 ? one : many}\u00a0${joinIds(ids)}`
}
