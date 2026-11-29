import type {
  AboutId,
  NetworkId,
  PlatformId,
  ScreenId,
  StartId,
} from "./content"

export const SCREEN_ICONS: Record<ScreenId, string> = {
  chat: "lucide:messages-square",
  voice: "lucide:audio-lines",
  friends: "lucide:users",
  switcher: "lucide:search",
  roles: "lucide:shield-check",
  login: "lucide:log-in",
}

export const NETWORK_ICONS: Record<NetworkId, string> = {
  protocol: "lucide:waypoints",
  homeserver: "lucide:server",
  interop: "lucide:blocks",
  source: "lucide:code-xml",
}

export const ABOUT_ICONS: Record<AboutId, string> = {
  id: "lucide:at-sign",
  federation: "lucide:network",
  clients: "lucide:app-window",
}

export const START_ICONS: Record<StartId, string> = {
  install: "lucide:download",
  account: "lucide:user-plus",
  chat: "lucide:message-circle",
}

export const PLATFORM_ICONS: Record<PlatformId, string> = {
  windows: "mdi:microsoft-windows",
  linux: "mdi:linux",
  android: "mdi:android",
  web: "lucide:globe",
}
