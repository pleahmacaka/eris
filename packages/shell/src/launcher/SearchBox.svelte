<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import IconButton from "@atrix/ui/IconButton.svelte"
import SearchField from "@atrix/ui/SearchField.svelte"
import Icon from "@iconify/svelte"
import type { Attachment } from "svelte/attachments"
import { type PowerAction, powerAction } from "../native"
import type { Launcher } from "./launcher.svelte"
import { timerKindLabel } from "./timers"

let { launcher }: { launcher: Launcher } = $props()

const MODE_LABELS = {
  run: m.launcher_mode_run,
  todo: m.launcher_mode_todo,
  calc: m.launcher_mode_calc,
  clip: m.launcher_mode_clip,
  emoji: m.launcher_mode_emoji,
}

const POWER: { id: PowerAction; icon: string; label: () => string }[] = [
  { id: "shutdown", icon: "lucide:power", label: m.dock_shutdown },
  { id: "sleep", icon: "lucide:moon", label: m.dock_sleep },
  { id: "restart", icon: "lucide:rotate-cw", label: m.dock_restart },
]

const route = $derived(launcher.route)

const modeLabel = $derived(
  route.mode === "timer"
    ? timerKindLabel(route.kind)
    : route.mode === "search"
      ? ""
      : MODE_LABELS[route.mode](),
)

const field: Attachment<HTMLElement> = node => {
  launcher.input = node.querySelector("input") ?? undefined

  return () => {
    launcher.input = undefined
  }
}

const run = (action: PowerAction) => {
  powerAction(action).catch(e => {
    launcher.error = e instanceof Error ? e.message : String(e)
  })
}

const track = (open: boolean) => (open ? "1fr" : "0fr")
</script>

<div class="flex min-w-0 shrink-0 items-center" {@attach field}>
  <div
    class="grid shrink-0 transition-[grid-template-columns] duration-200 ease-out"
    style:grid-template-columns={track(launcher.power)}
  >
    <div class="min-w-0 overflow-hidden">
      <IconButton
        icon="lucide:arrow-left"
        label={m.launcher_power_back()}
        class="mr-1"
        tabindex={launcher.power ? 0 : -1}
        onclick={launcher.closePower}
      />
    </div>
  </div>

  <div
    class="grid min-w-0 flex-1 transition-[grid-template-columns] duration-200 ease-out"
    style:grid-template-columns={track(!launcher.power)}
    inert={launcher.power}
  >
    <div class="flex min-w-0 items-center gap-1 overflow-hidden">
      <SearchField
        bind:value={launcher.query}
        label={m.launcher_placeholder()}
        class="h-10 flex-1"
        autocapitalize="off"
        oninput={() => launcher.reset()}
      />
      {#if modeLabel}
        <span class="badge badge-soft badge-primary badge-sm shrink-0 whitespace-nowrap">
          {modeLabel}
        </span>
      {/if}
    </div>
  </div>

  <div
    class={[
      "grid min-w-0 transition-[grid-template-columns] duration-200 ease-out",
      launcher.power && "flex-1",
    ]}
    style:grid-template-columns={track(launcher.power)}
    inert={!launcher.power}
  >
    <div class="flex min-w-0 items-center gap-2 overflow-hidden">
      {#each POWER as option (option.id)}
        <button type="button" class="btn h-10 min-w-0 flex-1 gap-2" onclick={() => run(option.id)}>
          <Icon icon={option.icon} class="size-4 shrink-0" />
          <span class="truncate">{option.label()}</span>
        </button>
      {/each}
    </div>
  </div>

  {#if !launcher.power}
    <IconButton
      icon="lucide:power"
      label={m.launcher_power()}
      class="ml-1 shrink-0"
      onclick={() => {
        launcher.power = true
      }}
    />
  {/if}
</div>
