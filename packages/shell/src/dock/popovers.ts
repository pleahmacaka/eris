import type { Placement } from "@eris/ui/Popover.svelte"
import type { MenuBox } from "./layout.svelte"

const CLOSE_MS = 160

type Claim = (key: string, rect: MenuBox | null) => void

const frames = (run: () => void) =>
  requestAnimationFrame(() => requestAnimationFrame(run))

// popovers animate with transforms; offset geometry ignores them, so the box is the settled one
const boxOf = (node: HTMLElement): MenuBox => ({
  left: node.offsetLeft,
  top: node.offsetTop,
  right: node.offsetLeft + node.offsetWidth,
  bottom: node.offsetTop + node.offsetHeight,
})

export const watchPopovers = (claim: Claim) => {
  const watched = new Map<HTMLElement, ResizeObserver>()
  const keys = new WeakMap<HTMLElement, string>()
  let count = 0

  const keyOf = (node: HTMLElement) => {
    let key = keys.get(node)

    if (!key) {
      key = `popover-${++count}`
      keys.set(node, key)
    }

    return key
  }

  const measure = (node: HTMLElement) => {
    if (node.matches(":popover-open")) {
      claim(keyOf(node), boxOf(node))
    }
  }

  const folding = (e: Event) => {
    if (e.target instanceof HTMLElement && e instanceof ToggleEvent) {
      e.target.toggleAttribute("data-folding", e.newState === "closed")
    }
  }

  const toggled = (e: Event) => {
    const node = e.target

    if (!(node instanceof HTMLElement) || !(e instanceof ToggleEvent)) {
      return
    }

    if (e.newState === "open") {
      measure(node)
      frames(() => measure(node))

      if (!watched.has(node)) {
        const observer = new ResizeObserver(() => measure(node))

        observer.observe(node)
        watched.set(node, observer)
      }

      return
    }

    watched.get(node)?.disconnect()
    watched.delete(node)

    // the bubble folds back into its neck after closing, so the window keeps its room until that ends
    setTimeout(() => {
      if (!node.matches(":popover-open")) {
        node.removeAttribute("data-folding")
        claim(keyOf(node), null)
      }
    }, CLOSE_MS)
  }

  document.addEventListener("beforetoggle", folding, true)
  document.addEventListener("toggle", toggled, true)

  return () => {
    document.removeEventListener("beforetoggle", folding, true)
    document.removeEventListener("toggle", toggled, true)

    for (const observer of watched.values()) {
      observer.disconnect()
    }
  }
}

export const clearBar = (placement: Placement) =>
  placement.startsWith("top") ? "mb-4" : "mt-4"

const rising = (placement: Placement) => placement.startsWith("top")

export const bubblePlacement = (placement: Placement): Placement =>
  rising(placement) ? "top" : "bottom"

export const bubble = (placement: Placement) =>
  rising(placement) ? "bubble-rise" : "bubble-fall"

export const bubbleTrigger = (open: boolean) => open && "text-primary"

export const barFill = (compact: boolean) =>
  !compact && "h-auto min-h-0 self-stretch my-0.5"

export const bubbleWide = (placement: Placement): Placement =>
  rising(placement) ? "top-end" : "bottom-end"
