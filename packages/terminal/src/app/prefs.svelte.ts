export type DataBits = 5 | 6 | 7 | 8

export type Parity = "N" | "O" | "E"

export type StopBits = 1 | 2

export type Prefs = {
  shell: string | null
  baud: number
  dataBits: DataBits
  parity: Parity
  stopBits: StopBits
  sideTabs: boolean
  tabsCollapsed: boolean
  tabsWidth: number
}

const KEY = "atrix-terminal.prefs"

export const TABS_WIDTH = { min: 9, base: 12.5, max: 24 }

const DEFAULTS: Prefs = {
  shell: null,
  baud: 115200,
  dataBits: 8,
  parity: "N",
  stopBits: 1,
  sideTabs: false,
  tabsCollapsed: false,
  tabsWidth: TABS_WIDTH.base,
}

const read = (): Prefs => {
  try {
    const saved: Partial<Prefs> = JSON.parse(localStorage.getItem(KEY) ?? "{}")

    return { ...DEFAULTS, ...saved }
  } catch {
    return { ...DEFAULTS }
  }
}

export const prefs = $state<Prefs>(read())

export const serialFrame = () =>
  `${prefs.dataBits}${prefs.parity}${prefs.stopBits}`

$effect.root(() => {
  $effect(() => {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  })
})

window.addEventListener("storage", e => {
  if (e.key === KEY) {
    Object.assign(prefs, read())
  }
})
