import { startAndroidSync } from "./android/sync.svelte.ts"

export { requestCalendarAccess, syncNow } from "./android/sync.svelte.ts"

export const startCalendarSync = () => {
  startAndroidSync()
}
