<script module lang="ts">
import type { MenuGroup } from "@atrix/ui/contextMenu.svelte.ts"
import { shellIcon } from "../shell-icons"
import { openTab, session } from "./tabs.svelte"

const serial = $state({ open: false })

export const newTerminalMenu = (): MenuGroup => ({
  label: m.terminal_new(),
  icon: "lucide:plus",
  items: [
    ...session.shells.map(shell => ({
      label: shell.name,
      icon: shellIcon(shell.id),
      run: () => openTab({ shell: shell.id }),
    })),
    "separator",
    {
      label: m.terminal_serial_open(),
      icon: "lucide:usb",
      run: () => {
        serial.open = true
      },
    },
  ],
})
</script>

<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import IconButton from "@atrix/ui/IconButton.svelte"
import MenuItem from "@atrix/ui/MenuItem.svelte"
import { menuKeys } from "@atrix/ui/menu.ts"
import Popover from "@atrix/ui/Popover.svelte"
import Separator from "@atrix/ui/Separator.svelte"
import Icon from "@iconify/svelte"
import SerialDialog from "./SerialDialog.svelte"

let picking = $state(false)

const openShell = (shell: string) => {
  picking = false
  openTab({ shell })
}
</script>

<div class="flex shrink-0 items-center gap-0.5">
  <IconButton
    icon="lucide:plus"
    label={m.terminal_tab_new()}
    onclick={() => openTab()}
  />
  <Popover
    label={m.terminal_shells()}
    placement="bottom-start"
    width="w-60"
    bind:open={picking}
  >
    {#snippet trigger(p)}
      <button
        {...p}
        type="button"
        class="btn btn-ghost btn-sm btn-square"
        aria-label={m.terminal_shells()}
        title={m.terminal_shells()}
      >
        <Icon icon="lucide:chevron-down" class="size-4" />
      </button>
    {/snippet}
    <div role="menu" tabindex="-1" class="flex flex-col" {@attach menuKeys}>
      {#each session.shells as shell (shell.id)}
        <MenuItem
          icon={shellIcon(shell.id)}
          label={shell.name}
          onclick={() => openShell(shell.id)}
        />
      {/each}
      <Separator />
      <MenuItem
        icon="lucide:usb"
        label={m.terminal_serial_open()}
        onclick={() => {
          picking = false
          serial.open = true
        }}
      />
    </div>
  </Popover>
</div>

<SerialDialog bind:open={serial.open} onconnect={openShell} />
