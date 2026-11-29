import type { MenuItem } from "./menu"

export type ContextMenuRequest = {
  items: MenuItem[]
  x: number
  y: number
  placement?: "up" | "down"
  anchor?: Element
}

export const contextMenu = $state<{ request: ContextMenuRequest | null }>({
  request: null,
})

export const openContextMenu = (request: ContextMenuRequest) => {
  const reopened =
    request.anchor !== undefined &&
    contextMenu.request?.anchor === request.anchor

  contextMenu.request = reopened ? null : request
}

export const closeContextMenu = () => {
  contextMenu.request = null
}
