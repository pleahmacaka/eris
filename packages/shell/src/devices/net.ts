import { native } from "@eris/core/native.ts"
import { Channel } from "@tauri-apps/api/core"

export type Info = {
  name: string
  platform: string
  host: boolean
}

export type Peer = Info & {
  id: string
  at: number
  removed: boolean
  seen: number
  online: boolean
}

export type NetEvent =
  | { type: "peers"; peers: Peer[] }
  | { type: "data"; from: string; data: string }
  | { type: "request"; id: number; from: string; data: string }
  | { type: "paired"; id: string }

export type Pairing = { code: string; expires: number }

export const transport = {
  start: (info: Info, on: (event: NetEvent) => void) =>
    native<string>("net_start", { info, channel: new Channel(on) }),
  info: (info: Info) => native<void>("net_info", { info }),
  send: (to: string | null, data: string) =>
    native<void>("net_send", { to, data }),
  issue: (minutes: number) => native<Pairing>("net_issue", { minutes }),
  cancel: () => native<void>("net_cancel"),
  join: (code: string) => native<string>("net_join", { code }),
  unpair: (id: string) => native<void>("net_unpair", { id }),
  roster: () => native<Peer[] | null>("net_roster"),
}
