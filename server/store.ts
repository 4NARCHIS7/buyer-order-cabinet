// Хранение: SQLite, один файл. Больше нигде в проекте нет запросов к базе.
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import type { Order, Role } from '../src/domain/order.ts'

export interface Session {
  /** Пространство посетителя: свои заявки у каждого, чужие недоступны. */
  space: string
  role: Role
  /** Организация покупателя. У менеджера null: он видит заявки всех покупателей пространства. */
  inn: string | null
}

const secret = () => randomBytes(24).toString('base64url')

export class Store {
  private db: DatabaseSync

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS spaces (
        id TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        inn TEXT
      );
      CREATE TABLE IF NOT EXISTS orders (
        space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
        number INTEGER NOT NULL,
        inn TEXT NOT NULL,
        body TEXT NOT NULL,
        PRIMARY KEY (space, number)
      );
      CREATE TABLE IF NOT EXISTS links (
        id TEXT PRIMARY KEY,
        space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
        order_number INTEGER NOT NULL,
        invoice_number TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
    `)
  }

  createSpace(now: number): string {
    const id = secret()
    this.db.prepare('INSERT INTO spaces VALUES (?, ?)').run(id, now)
    return id
  }

  /** Вместе с пространством база сама удаляет его заявки, входы и ссылки. */
  deleteSpacesOlderThan(time: number): void {
    this.db.prepare('DELETE FROM spaces WHERE created_at < ?').run(time)
  }

  createSession(session: Session): string {
    const token = secret()
    this.db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').run(token, session.space, session.role, session.inn)
    return token
  }

  findSession(token: string): Session | null {
    const row = this.db.prepare('SELECT space, role, inn FROM sessions WHERE token = ?').get(token)
    return row ? ({ ...row } as unknown as Session) : null
  }

  listOrders(session: Session): Order[] {
    const rows = this.db
      .prepare('SELECT body FROM orders WHERE space = ? AND (? IS NULL OR inn = ?) ORDER BY number DESC')
      .all(session.space, session.inn, session.inn)
    return rows.map((row) => JSON.parse(String(row.body)))
  }

  /** Чужая и несуществующая заявки неразличимы: обе «не найдены». */
  findOrder(session: Session, number: number): Order | null {
    const row = this.db
      .prepare('SELECT body FROM orders WHERE space = ? AND number = ? AND (? IS NULL OR inn = ?)')
      .get(session.space, number, session.inn, session.inn)
    return row ? JSON.parse(String(row.body)) : null
  }

  saveOrder(space: string, order: Order): void {
    this.db
      .prepare('INSERT INTO orders VALUES (?, ?, ?, ?) ON CONFLICT (space, number) DO UPDATE SET body = excluded.body')
      .run(space, order.number, order.payer.inn, JSON.stringify(order))
  }

  createLink(space: string, orderNumber: number, invoiceNumber: string, expiresAt: number): string {
    const id = secret()
    this.db.prepare('INSERT INTO links VALUES (?, ?, ?, ?, ?)').run(id, space, orderNumber, invoiceNumber, expiresAt)
    return id
  }

  findLink(id: string, now: number): { space: string; orderNumber: number; invoiceNumber: string } | null {
    const row = this.db.prepare('SELECT * FROM links WHERE id = ? AND expires_at > ?').get(id, now)
    if (!row) return null
    return { space: String(row.space), orderNumber: Number(row.order_number), invoiceNumber: String(row.invoice_number) }
  }

  close(): void {
    this.db.close()
  }
}
