<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import IconButton from "@atrix/ui/IconButton.svelte"
import WindowControls from "@atrix/ui/WindowControls.svelte"
import { prefs } from "./prefs.svelte"
import SideTools from "./SideTools.svelte"
import TabStrip from "./TabStrip.svelte"
import { session } from "./tabs.svelte"
</script>

<header
  class="flex h-10 shrink-0 items-center gap-1 ps-2 pe-1.5 select-none"
  data-tauri-drag-region
>
  {#if !prefs.sideTabs}
    <TabStrip />
  {:else if prefs.tabsCollapsed}
    <SideTools />
  {/if}
  <div class="h-full min-w-4 flex-1" data-tauri-drag-region></div>
  <IconButton
    icon="lucide:settings"
    label={m.common_settings()}
    class="shrink-0"
    onclick={() => (session.settingsOpen = true)}
  />
  <WindowControls />
</header>
