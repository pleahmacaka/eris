import { prefersReducedMotion } from "svelte/motion"

const RUNES = [..."ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ"]
const DURATION_MS = 650
const MAX_NODES = 600
const SKIPPED = new Set(["SCRIPT", "STYLE", "TEXTAREA", "TITLE", "NOSCRIPT"])

type Target = { node: Text; text: string; shown: string }

const rune = () => RUNES[Math.floor(Math.random() * RUNES.length)]

const visible = (element: Element | null) => {
  if (!element || SKIPPED.has(element.tagName)) {
    return false
  }

  const box = element.getBoundingClientRect()

  return box.bottom > 0 && box.top < innerHeight && box.width > 0
}

const collect = (root: Element) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const targets: Target[] = []

  while (walker.nextNode() && targets.length < MAX_NODES) {
    const node = walker.currentNode as Text
    const text = node.nodeValue ?? ""

    if (text.trim() !== "" && visible(node.parentElement)) {
      targets.push({ node, text, shown: text })
    }
  }

  return targets
}

const frameText = (text: string, revealed: number) =>
  [...text]
    .map((char, index) =>
      index < revealed || char.trim() === "" ? char : rune(),
    )
    .join("")

export const scrambleText = (root: Element = document.body) => {
  if (prefersReducedMotion.current) {
    return
  }

  const targets = collect(root)
  const start = performance.now()

  const step = (now: number) => {
    const progress = Math.min(1, (now - start) / DURATION_MS)

    for (const target of targets) {
      if (target.node.nodeValue !== target.shown) {
        continue
      }

      const length = [...target.text].length
      const next =
        progress === 1
          ? target.text
          : frameText(target.text, Math.floor(length * progress))

      target.node.nodeValue = next
      target.shown = next
    }

    if (progress < 1) {
      requestAnimationFrame(step)
    }
  }

  requestAnimationFrame(step)
}
