<script lang="ts">
import { logFailure } from "@eris/core/logging.ts"
import { desktop } from "@eris/core/platform.ts"
import { m } from "@eris/i18n/messages.js"
import { startReminders } from "@eris/shell/calendar/reminders.ts"
import { roster } from "@eris/shell/devices/roster.svelte.ts"
import { invoke } from "@tauri-apps/api/core"

if (desktop) {
  invoke("tray_labels", { settings: m.tray_settings(), quit: m.shell_quit() }).catch(() => {})
  startReminders()
}

roster.start().catch(e => logFailure("net start", e))
</script>

