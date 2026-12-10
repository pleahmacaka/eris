<script lang="ts">
import "../app.css"
import "virtual:iconify-embed"
import { startExternalLinks } from "@eris/core/links.ts"
import { startLogging } from "@eris/core/logging.ts"
import { startAppearance } from "@eris/core/store/appearance.svelte.ts"
import { followSettings } from "@eris/core/store/follow.ts"
import { currentLocale } from "@eris/core/store/locale.ts"
import { startTitleTips } from "@eris/ui/tooltip.ts"
import type { Snippet } from "svelte"

let { children }: { children: Snippet } = $props()

const shell = location.pathname.startsWith("/shell/")

document.documentElement.lang = currentLocale()

startLogging()
startTitleTips()

if (!shell) {
  startAppearance()
  startExternalLinks()
}
</script>

<svelte:window onstorage={shell ? undefined : followSettings} />

{@render children()}
