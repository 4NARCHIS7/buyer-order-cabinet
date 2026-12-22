import box from '../assets/products/box.webp'
import cap from '../assets/products/cap.webp'
import coupling from '../assets/products/coupling.webp'
import elbow45 from '../assets/products/elbow45.webp'
import elbow87 from '../assets/products/elbow87.webp'
import pipe from '../assets/products/pipe.webp'
import tee from '../assets/products/tee.webp'
import valve from '../assets/products/valve.webp'

// Картинка условная и выбирается по слову в названии. Для всего незнакомого показываем коробку.
const images: [RegExp, string][] = [
  [/^отвод.*45/i, elbow45],
  [/^отвод/i, elbow87],
  [/^труба/i, pipe],
  [/^тройник/i, tee],
  [/^муфта/i, coupling],
  [/^заглушка/i, cap],
  [/^клапан/i, valve],
]

export function ProductImage({ name }: { name: string }) {
  const image = images.find(([pattern]) => pattern.test(name))?.[1] ?? box
  return <img className="product" src={image} alt="" width={64} height={64} />
}
