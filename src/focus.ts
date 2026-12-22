/** Показывает товар в списке и ставит на него фокус, чтобы с клавиатуры можно было продолжить с этого места. */
export function focusItem(id: number) {
  const item = document.getElementById(`p${id}`)
  item?.focus({ preventScroll: true })
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  item?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'nearest' })
}
