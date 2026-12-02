import { chats } from "@atrix/host/chat/chats.svelte.ts"
import { hostById, LOCAL } from "@atrix/host/p2p/hosts.svelte.ts"
import { type Row, setPinned } from "@atrix/host/store/conversations.svelte.ts"
import { goPage, openConversation } from "@atrix/host/store/nav.svelte.ts"
import { panes } from "@atrix/host/store/panes.svelte.ts"
import { markRead, unread } from "@atrix/host/store/unread.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import type { MenuAction, MenuItem } from "@atrix/ui/contextMenu.svelte.ts"

const markItem = (
  label: string,
  icon: string,
  run: () => unknown,
): MenuAction => ({
  label,
  icon,
  run,
})

const readItems = (row: Row): MenuItem[] => {
  const current = row.item.current
  const host = current.kind === "session" ? hostById(current.host) : null

  if (host) {
    if (row.status === "done") {
      return [
        markItem(m.menu_mark_read(), "lucide:check-check", () =>
          host.seen(row.id, row.turn),
        ),
      ]
    }

    return []
  }

  return unread.has(row.item.key)
    ? [
        markItem(m.menu_mark_read(), "lucide:check-check", () =>
          markRead(row.item.key),
        ),
      ]
    : []
}

const closeItems = (row: Row): MenuItem[] => {
  const current = row.item.current

  if (current.kind === "chat") {
    return [
      "separator",
      {
        label: m.menu_delete_chat(),
        icon: "lucide:trash-2",
        danger: true,
        confirm: m.menu_confirm_delete(),
        run: () => {
          setPinned(row.item.key, false)

          return chats.remove(current.id)
        },
      },
    ]
  }

  const host = hostById(current.host)

  if (!host?.state?.open.some(s => s.id === current.id)) {
    return []
  }

  return [
    "separator",
    markItem(m.menu_close_session(), "lucide:circle-x", () => {
      panes.forget(current)

      return host.close(current.id)
    }),
  ]
}

export const pinItem = (row: Row): MenuAction =>
  row.pinned
    ? markItem(m.sessions_unpin(), "lucide:pin-off", () =>
        setPinned(row.item.key, false),
      )
    : markItem(m.sessions_pin(), "lucide:pin", () =>
        setPinned(row.item.key, true),
      )

const openFolder = (row: Row): MenuItem[] => {
  const current = row.item.current

  if (current.kind !== "session" || current.host !== LOCAL || !row.item.cwd) {
    return []
  }

  const cwd = row.item.cwd

  return [
    markItem(m.menu_open_folder(), "lucide:folder-open", () => {
      import("@tauri-apps/plugin-opener")
        .then(({ openPath }) => openPath(cwd))
        .catch(() => undefined)
    }),
  ]
}

export const conversationMenu = (
  row: Row,
  onRename?: () => void,
): MenuItem[] => {
  const { item } = row
  const current = item.current
  const split = (side: "right" | "bottom") => {
    goPage("chat")
    panes.split(panes.active.id, side, current)
  }
  const copy = (text: string) => navigator.clipboard.writeText(text)

  return [
    markItem(m.menu_open(), "lucide:square-arrow-out-up-right", () =>
      openConversation(current),
    ),
    {
      label: m.menu_open_right(),
      icon: "lucide:columns-2",
      disabled: !panes.canSplit(panes.active.id, "right"),
      run: () => split("right"),
    },
    {
      label: m.menu_open_below(),
      icon: "lucide:rows-2",
      disabled: !panes.canSplit(panes.active.id, "bottom"),
      run: () => split("bottom"),
    },
    ...openFolder(row),
    pinItem(row),
    ...(onRename ? [markItem(m.menu_rename(), "lucide:pencil", onRename)] : []),
    ...readItems(row),
    "separator",
    markItem(m.menu_copy_title(), "lucide:type", () => copy(item.title)),
    markItem(m.menu_copy_id(), "lucide:fingerprint", () => copy(current.id)),
    ...closeItems(row),
  ]
}
