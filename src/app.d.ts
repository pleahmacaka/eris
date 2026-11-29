declare global {
  namespace App {}
}

declare module "matrix-js-sdk/lib/@types/event" {
  interface AccountDataEvents {
    "com.arixlab.eris.hidden_channels": { rooms: string[] }
    "com.arixlab.eris.blocked_domains": { domains: string[] }
  }
}

export {}
