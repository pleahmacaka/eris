export const REPO = "https://github.com/pleahmacaka/eris"

export const RELEASES = `${REPO}/releases/latest`

export const ARIXLAB = "https://arixlab.com"

export const DEMO_PATH = "demo/"

export const MATRIX_PATH = "matrix/"

export const MATRIX_ORG = "https://matrix.org"

export const DOWNLOAD_PATH = "download/"

export const PAGES = [
  { path: DOWNLOAD_PATH, key: "download" },
  { path: DEMO_PATH, key: "demo" },
  { path: MATRIX_PATH, key: "about" },
] as const

type PageKey = (typeof PAGES)[number]["key"]

export const pageLinks = (t: Record<PageKey, string>, path: string) =>
  PAGES.map(page => ({
    href: page.path === path ? "./" : `${path === "" ? "" : "../"}${page.path}`,
    label: t[page.key],
    current: page.path === path,
  }))

export const ABOUT_IDS = ["id", "federation", "clients"] as const

export type AboutId = (typeof ABOUT_IDS)[number]

export const START_IDS = ["install", "account", "chat"] as const

export type StartId = (typeof START_IDS)[number]

export const SCREEN_IDS = [
  "chat",
  "voice",
  "friends",
  "switcher",
  "roles",
  "login",
] as const

export type ScreenId = (typeof SCREEN_IDS)[number]

export const NETWORK_IDS = [
  "protocol",
  "homeserver",
  "interop",
  "source",
] as const

export type NetworkId = (typeof NETWORK_IDS)[number]

export const INSTALLERS = [
  { id: "windows", name: "Windows", formats: [".msi", ".exe"] },
  { id: "linux", name: "Linux", formats: [".AppImage", ".deb"] },
  { id: "android", name: "Android", formats: [".apk"] },
] as const

export type PlatformId = (typeof INSTALLERS)[number]["id"] | "web"
