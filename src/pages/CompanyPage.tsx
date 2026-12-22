import { demoPayer } from '../domain/seed.ts'

const rows = [
  ['Организация', demoPayer.name],
  ['ИНН', demoPayer.inn],
  ['КПП', demoPayer.kpp],
  ['Адрес', demoPayer.address],
  ['Почта', demoPayer.email],
]

export function CompanyPage() {
  return (
    <>
      <h1>Реквизиты</h1>
      <p className="lead">Эти данные мы ставим в ваши заявки и счета.</p>
      <dl className="card company">
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
