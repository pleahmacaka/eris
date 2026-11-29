import type { ColorScheme } from "#lib/brand/themeFamilies.js"
import { THEME_PREVIEW_KEY } from "#lib/brand/themePreview.js"

type ThemeChoice = Record<ColorScheme, string> & { id: string }

const SYSTEM_LIGHT = "(prefers-color-scheme: light)"

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"

const THEME_COLOR = 'meta[name="theme-color"]'

const SURFACE = "--color-base-100"

const REVEAL_CLASS = "theme-reveal"

const REVEAL_PROPERTIES = ["--reveal-x", "--reveal-y", "--reveal-r"]

let pointer: { x: number; y: number } | null = null

let reveals = 0

const track = (e: PointerEvent) => {
  pointer = { x: e.clientX, y: e.clientY }
}

const stored = () => {
  try {
    return sessionStorage.getItem(THEME_PREVIEW_KEY)
  } catch {
    return null
  }
}

const remember = (theme: string | null) => {
  try {
    if (theme === null) {
      sessionStorage.removeItem(THEME_PREVIEW_KEY)
    } else {
      sessionStorage.setItem(THEME_PREVIEW_KEY, theme)
    }
  } catch {
    return
  }
}

const paint = (theme: string) => {
  const root = document.documentElement

  root.dataset.theme = theme
  document
    .querySelector(THEME_COLOR)
    ?.setAttribute(
      "content",
      getComputedStyle(root).getPropertyValue(SURFACE).trim(),
    )
}

const reveal = (theme: string) => {
  const root = document.documentElement

  if (root.dataset.theme === theme) {
    return
  }

  if (
    !("startViewTransition" in document) ||
    matchMedia(REDUCED_MOTION).matches
  ) {
    paint(theme)

    return
  }

  reveals += 1

  const current = reveals
  const { x, y } = pointer ?? { x: innerWidth / 2, y: innerHeight / 2 }
  const radius = Math.hypot(
    Math.max(x, innerWidth - x),
    Math.max(y, innerHeight - y),
  )

  root.style.setProperty("--reveal-x", `${x}px`)
  root.style.setProperty("--reveal-y", `${y}px`)
  root.style.setProperty("--reveal-r", `${radius}px`)
  root.classList.add(REVEAL_CLASS)

  void document
    .startViewTransition(() => paint(theme))
    .finished.finally(() => {
      if (current !== reveals) {
        return
      }

      root.classList.remove(REVEAL_CLASS)

      for (const name of REVEAL_PROPERTIES) {
        root.style.removeProperty(name)
      }
    })
}

class ThemePreview {
  family = $state<string | null>(null)

  scheme = $state<ColorScheme>("dark")

  active = $state(false)

  #choice: ThemeChoice | null = null

  shows(family: string) {
    return this.active && this.family === family
  }

  restore(choices: ThemeChoice[], fallback: string) {
    addEventListener("pointerdown", track, { capture: true, passive: true })

    const theme = stored()

    if (theme === null) {
      return
    }

    const dark = choices.find(choice => choice.dark === theme)
    const light = choices.find(choice => choice.light === theme)

    if (dark) {
      this.#show(dark, "dark", paint)
    } else if (light) {
      this.#show(light, "light", paint)
    } else {
      this.active = false
      paint(fallback)
      remember(null)
    }
  }

  toggle(choice: ThemeChoice, fallback: string) {
    if (this.shows(choice.id)) {
      this.reset(fallback)

      return
    }

    const system = matchMedia(SYSTEM_LIGHT).matches ? "light" : "dark"

    this.#show(choice, this.active ? this.scheme : system)
  }

  setScheme(scheme: ColorScheme) {
    if (this.#choice) {
      this.#show(this.#choice, scheme)
    }
  }

  reset(fallback: string) {
    this.active = false
    reveal(fallback)
    remember(null)
  }

  #show(choice: ThemeChoice, scheme: ColorScheme, apply = reveal) {
    this.#choice = choice
    this.family = choice.id
    this.scheme = scheme
    this.active = true
    apply(choice[scheme])
    remember(choice[scheme])
  }
}

export const themePreview = new ThemePreview()
