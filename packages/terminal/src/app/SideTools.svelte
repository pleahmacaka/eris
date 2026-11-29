<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import IconButton from "@atrix/ui/IconButton.svelte"
import NewTab from "./NewTab.svelte"
import { prefs } from "./prefs.svelte"
</script>

<IconButton
  icon={prefs.tabsCollapsed ? "lucide:panel-left-open" : "lucide:panel-left-close"}
  label={prefs.tabsCollapsed ? m.terminal_tabs_expand() : m.terminal_tabs_collapse()}
  class="shrink-0"
  onclick={() => (prefs.tabsCollapsed = !prefs.tabsCollapsed)}
/>
<NewTab />
