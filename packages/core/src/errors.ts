export const SESSION_BUSY = "session_busy"

export const isBusyError = (e: unknown) =>
  e instanceof Error && e.message === SESSION_BUSY

export const SESSION_GONE = "session_gone"

export const isGoneError = (e: unknown) =>
  e instanceof Error && e.message === SESSION_GONE
