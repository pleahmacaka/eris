<script lang="ts">
import { m } from "@eris/i18n/messages.js"
import IconButton from "@eris/ui/IconButton.svelte"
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
