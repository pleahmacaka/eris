import { getCurrentWindow } from "@tauri-apps/api/window"
import { prefersReducedMotion } from "svelte/motion"
import { isDesktopApp } from "#lib/shell/platform.js"
import {
  loadThemeFamily,
  loadThemePreference,
  resolveColorScheme,
  resolveTheme,
  saveThemeFamily,
  saveThemePreference,
  type ThemePreference,
} from "#lib/shell/theme.js"
import {
  type ColorScheme,
  DEFAULT_THEME_FAMILY,
  THEME_FAMILIES,
  type ThemeFamily,
} from "#lib/shell/themeFamilies.js"

const SYSTEM_DARK = "(prefers-color-scheme: dark)"

const REVEAL_CLASS = "theme-reveal"

let pointer: { x: number; y: number } | null = null

let reveals = 0

class ThemeStore {
  preference = $state<ThemePreference>("system")
  family = $state<ThemeFamily>(DEFAULT_THEME_FAMILY)
  scheme = $state<ColorScheme>("dark")

  get palette() {
    return THEME_FAMILIES[this.family][this.scheme]
  }

  start() {
    const system = matchMedia(SYSTEM_DARK)

    this.preference = loadThemePreference(localStorage)
    this.family = loadThemeFamily(localStorage)
    this.#apply(system.matches)
    this.#syncWindow()
    system.addEventListener("change", () => this.#reveal())
    addEventListener(
      "pointerdown",
      (event: PointerEvent) => {
        pointer = { x: event.clientX, y: event.clientY }
      },
      { capture: true, passive: true },
    )
  }

  set(preference: ThemePreference) {
    this.preference = preference
    saveThemePreference(localStorage, preference)
    this.#reveal()
    this.#syncWindow()
  }

  setFamily(family: ThemeFamily) {
    this.family = family
    saveThemeFamily(localStorage, family)
    this.#reveal()
  }

  #reveal() {
    const systemDark = matchMedia(SYSTEM_DARK).matches
    const change = () => this.#apply(systemDark)
    const root = document.documentElement
    const next = resolveTheme(
      this.family,
      resolveColorScheme(this.preference, systemDark),
    ).name

    if (
      root.dataset.theme === next ||
      !("startViewTransition" in document) ||
      prefersReducedMotion.current
    ) {
      change()
      return
    }

    reveals += 1

    const reveal = reveals

    const { x, y } = pointer ?? { x: innerWidth / 2, y: innerHeight / 2 }
    const radius = Math.hypot(
      Math.max(x, innerWidth - x),
      Math.max(y, innerHeight - y),
    )

    root.style.setProperty("--reveal-x", `${x}px`)
    root.style.setProperty("--reveal-y", `${y}px`)
    root.style.setProperty("--reveal-r", `${radius}px`)
    root.classList.add(REVEAL_CLASS)

    void document.startViewTransition(change).finished.finally(() => {
      if (reveal !== reveals) {
        return
      }

      root.classList.remove(REVEAL_CLASS)

      for (const name of ["--reveal-x", "--reveal-y", "--reveal-r"]) {
        root.style.removeProperty(name)
      }
    })
  }

  #apply(systemDark: boolean) {
    const scheme = resolveColorScheme(this.preference, systemDark)
    const theme = resolveTheme(this.family, scheme)
    const root = document.documentElement

    this.scheme = scheme
    root.dataset.theme = theme.name
    root.style.colorScheme = scheme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme.themeColor)
  }

  #syncWindow() {
    if (isDesktopApp()) {
      void getCurrentWindow().setTheme(
        this.preference === "system" ? null : this.preference,
      )
    }
  }
}

export const themeStore = new ThemeStore()
