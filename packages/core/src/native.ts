import { m } from "@eris/i18n/messages.js"
import { type InvokeArgs, invoke } from "@tauri-apps/api/core"

export const messageOf = (raw: unknown) => {
  const text = String(raw)
  const split = text.indexOf(":")
  const code = split === -1 ? text : text.slice(0, split)
  const detail = split === -1 ? "" : text.slice(split + 1)

  switch (code) {
    case "pair_code_invalid":
      return m.error_pair_code()
    case "pair_expired":
      return m.sync_expired()
    case "pair_unreachable":
      return m.error_pair_unreachable()
    case "pair_self":
      return m.error_pair_self()
    case "peer_offline":
      return m.error_peer_offline()
    case "peer_timeout":
      return m.error_peer_timeout()
    case "net_key_invalid":
      return m.error_net_key_invalid({ path: detail })
    default:
      return text
  }
}

export const native = <T>(command: string, args?: InvokeArgs) =>
  invoke<T>(command, args).catch((e: unknown) => {
    throw new Error(messageOf(e))
  })
