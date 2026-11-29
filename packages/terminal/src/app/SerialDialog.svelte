<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import EmptyState from "@atrix/ui/EmptyState.svelte"
import IconButton from "@atrix/ui/IconButton.svelte"
import MenuItem from "@atrix/ui/MenuItem.svelte"
import Modal from "@atrix/ui/Modal.svelte"
import { menuKeys } from "@atrix/ui/menu.ts"
import Popover from "@atrix/ui/Popover.svelte"
import Select from "@atrix/ui/Select.svelte"
import Icon from "@iconify/svelte"
import { untrack } from "svelte"
import { type SerialPort, serialPorts } from "../pty"
import {
  type DataBits,
  type Parity,
  prefs,
  type StopBits,
  serialFrame,
} from "./prefs.svelte"

const BAUDS = [
  9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600, 1000000, 1500000,
  2000000, 3000000,
]

const MAX_BAUD = 4294967295

const DATA_BITS: DataBits[] = [5, 6, 7, 8]

const DATA_OPTIONS = DATA_BITS.map(bits => ({
  value: bits,
  label: m.terminal_serial_data_bits_value({ bits }),
}))

const PARITY_OPTIONS: { value: Parity; label: string }[] = [
  { value: "N", label: m.terminal_serial_parity_none() },
  { value: "O", label: m.terminal_serial_parity_odd() },
  { value: "E", label: m.terminal_serial_parity_even() },
]

const STOP_OPTIONS: { value: StopBits; label: string }[] = [
  { value: 1, label: m.terminal_serial_stop_one() },
  { value: 2, label: m.terminal_serial_stop_two() },
]

const grouping = new Intl.NumberFormat("en-US")

const formatBaud = (value: number) =>
  grouping.format(value).replaceAll(",", " ")

const parseBaud = (text: string) => {
  const digits = [...text].filter(c => c !== " " && c !== ",").join("")

  if (digits === "" || ![...digits].every(c => c >= "0" && c <= "9")) {
    return null
  }

  const value = Number(digits)

  return value > 0 && value <= MAX_BAUD ? value : null
}

let {
  open = $bindable(false),
  onconnect,
}: { open?: boolean; onconnect: (shell: string) => void } = $props()

let ports = $state<SerialPort[]>([])

let chosen = $state<string | null>(null)

let loading = $state(false)

let presets = $state(false)

let draft = $state(formatBaud(prefs.baud))

const baud = $derived(parseBaud(draft))

const pickBaud = (value: number) => {
  presets = false
  prefs.baud = value
  draft = formatBaud(value)
}

const typeBaud = (text: string) => {
  draft = text

  if (baud !== null) {
    prefs.baud = baud
  }
}

const refresh = async () => {
  loading = true
  ports = await serialPorts().catch(() => [])
  loading = false

  if (!ports.some(port => port.id === chosen)) {
    chosen = ports[0]?.id ?? null
  }
}

$effect(() => {
  if (open) {
    draft = untrack(() => formatBaud(prefs.baud))
    refresh()
  }
})

const connect = () => {
  if (chosen && baud !== null) {
    open = false
    onconnect(`${chosen}@${baud}:${serialFrame()}`)
  }
}
</script>

<Modal bind:open label={m.terminal_serial_title()} class="w-full max-w-md">
  <div class="flex flex-col gap-4 p-5">
    <h2 class="flex items-center gap-2 text-base font-semibold">
      <Icon icon="lucide:usb" class="size-5" />
      <span class="min-w-0 flex-1 truncate">{m.terminal_serial_title()}</span>
      <IconButton
        icon="lucide:refresh-cw"
        label={m.terminal_serial_refresh()}
        busy={loading}
        onclick={refresh}
      />
    </h2>

    <div class="flex flex-col gap-1.5">
      <span class="text-xs font-medium text-base-content/60">
        {m.terminal_serial_ports()}
      </span>
      {#if ports.length > 0}
        <div
          role="listbox"
          aria-label={m.terminal_serial_ports()}
          class="flex max-h-60 flex-col gap-0.5 overflow-y-auto"
        >
          {#each ports as port (port.id)}
            {@const selected = chosen === port.id}
            <button
              type="button"
              role="option"
              aria-selected={selected}
              title={port.detail ? `${port.name} ${port.detail}` : port.name}
              class={[
                "flex h-9 w-full min-w-0 cursor-pointer items-center gap-3",
                "rounded-field px-3",
                "text-left text-sm transition-colors duration-140",
                selected
                  ? "bg-primary/8 text-primary"
                  : "hover:bg-base-content/8",
              ]}
              onclick={() => (chosen = port.id)}
              ondblclick={connect}
            >
              <span class="w-24 shrink-0 truncate font-medium">
                {port.name}
              </span>
              <span class="min-w-0 flex-1 truncate text-base-content/60">
                {port.detail ?? ""}
              </span>
            </button>
          {/each}
        </div>
      {:else}
        <EmptyState
          icon="lucide:usb"
          text={m.terminal_serial_none()}
          dashed
          class="py-6"
        />
      {/if}
    </div>

    <div class="flex flex-col gap-1.5">
      <span class="text-xs font-medium text-base-content/60">
        {m.terminal_serial_baud()}
      </span>
      <div
        class={["input input-sm w-full pe-1", baud === null && "input-error"]}
      >
        <input
          class="min-w-0 grow tabular-nums"
          aria-label={m.terminal_serial_baud()}
          aria-invalid={baud === null}
          inputmode="numeric"
          autocomplete="off"
          spellcheck="false"
          value={draft}
          oninput={e => typeBaud(e.currentTarget.value)}
          onblur={() => {
            if (baud !== null) {
              draft = formatBaud(baud)
            }
          }}
          onkeydown={e => e.key === "Enter" && connect()}
        />
        <Popover
          label={m.terminal_serial_baud_presets()}
          placement="bottom-end"
          width="w-40"
          bind:open={presets}
        >
          {#snippet trigger(p)}
            <button
              {...p}
              type="button"
              class="btn btn-ghost btn-xs btn-square"
              aria-label={m.terminal_serial_baud_presets()}
              title={m.terminal_serial_baud_presets()}
            >
              <Icon icon="lucide:chevron-down" class="size-4" />
            </button>
          {/snippet}
          <div role="menu" tabindex="-1" class="flex flex-col" {@attach menuKeys}>
            {#each BAUDS as value (value)}
              <MenuItem
                label={formatBaud(value)}
                selected={value === baud}
                class="tabular-nums"
                onclick={() => pickBaud(value)}
              />
            {/each}
          </div>
        </Popover>
      </div>
      {#if baud === null}
        <span class="text-xs text-error">{m.terminal_serial_baud_invalid()}</span>
      {/if}
    </div>

    <div class="flex flex-col gap-1.5">
      <span class="flex items-center gap-2 text-xs font-medium text-base-content/60">
        {m.terminal_serial_frame()}
        <span class="badge badge-ghost badge-sm">{serialFrame()}</span>
      </span>
      <div class="grid grid-cols-3 gap-2">
        <Select
          label={m.terminal_serial_data_bits()}
          options={DATA_OPTIONS}
          bind:value={prefs.dataBits}
          class="w-full"
        />
        <Select
          label={m.terminal_serial_parity()}
          options={PARITY_OPTIONS}
          bind:value={prefs.parity}
          class="w-full"
        />
        <Select
          label={m.terminal_serial_stop_bits()}
          options={STOP_OPTIONS}
          bind:value={prefs.stopBits}
          class="w-full"
        />
      </div>
    </div>

    <div class="flex justify-end gap-2">
      <button
        type="button"
        class="btn btn-ghost btn-sm"
        onclick={() => (open = false)}
      >
        {m.common_cancel()}
      </button>
      <button
        type="button"
        class="btn btn-primary btn-sm"
        disabled={!chosen || baud === null}
        onclick={connect}
      >
        <Icon icon="lucide:plug" class="size-4" />
        {m.common_connect()}
      </button>
    </div>
  </div>
</Modal>
