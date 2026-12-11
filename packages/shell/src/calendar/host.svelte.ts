import { invoke } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"
import { drizzle } from "drizzle-orm/sqlite-proxy"

type Rows = { columns: string[]; rows: unknown[][] }

export class CalendarHost {
  readonly id = "local"

  readonly instance = crypto.randomUUID()

  dsChange = $state<{ name: string | null } | null>(null)

  constructor() {
    listen("calendar-changed", () => {
      this.dsChange = { name: null }
    }).catch(() => undefined)
  }

  dsQuery = (_name: string, sql: string, params: unknown[] = []) =>
    invoke<Rows>("calendar_query", { sql, params })

  dsExecute = (_name: string, sql: string, params: unknown[] = []) =>
    invoke<number>("calendar_execute", { sql, params })
}

export type Backend = CalendarHost

export const calendarHost = new CalendarHost()

export const datasource = <TSchema extends Record<string, unknown>>(
  host: Backend,
  name: string,
  schema?: TSchema,
) =>
  drizzle<TSchema>(
    async (query, params, method) => {
      if (method === "run") {
        await host.dsExecute(name, query, params)

        return { rows: [] }
      }

      const { rows } = await host.dsQuery(name, query, params)

      return { rows: method === "get" ? rows[0] : rows }
    },
    { schema },
  )
