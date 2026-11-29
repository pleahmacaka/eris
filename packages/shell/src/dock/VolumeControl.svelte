<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import Popover, { type Placement } from "@atrix/ui/Popover.svelte"
  import Icon from "@iconify/svelte"
  import * as native from "#lib/native/index.js"
  import Mixer from "./Mixer.svelte"
  import { barFill, bubble, bubblePlacement, bubbleTrigger } from "./popovers"
  import { sendVolume, volumeIcon } from "./sound"

  type Props = {
    volume: native.Volume
    compact?: boolean
    placement: Placement
    onchange: (volume: native.Volume) => void
    ontogglemute: () => void
  }

  let { volume, compact = false, placement, onchange, ontogglemute }: Props =
    $props()

  const STEP = 0.05

  let open = $state(false)
  let outputs = $state<native.AudioDevice[]>([])
  let inputs = $state<native.AudioDevice[]>([])
  let switching = $state(false)

  const loadDevices = async () => {
    const [output, input] = await Promise.all([
      native.audioDevices(false).catch(() => []),
      native.audioDevices(true).catch(() => []),
    ])

    outputs = output
    inputs = input
  }

  $effect(() => {
    if (open) {
      loadDevices()
    }
  })

  const level = $derived(Math.round(volume.level * 100))

  const icon = $derived(volumeIcon(volume.level, volume.muted))

  const label = $derived(
    volume.muted ? m.dock_volume_muted() : m.dock_volume_level({ percent: level }),
  )

  const apply = (next: number) => {
    const clamped = Math.min(1, Math.max(0, Math.round(next * 100) / 100))

    onchange({ level: clamped, muted: false })
    sendVolume(clamped)
  }

  const onwheel = (e: WheelEvent) => {
    e.preventDefault()
    apply(volume.level + (e.deltaY < 0 ? STEP : -STEP))
  }

  const pick = async (id: string) => {
    switching = true
    await native.setAudioDevice(id).catch(() => undefined)
    await loadDevices()
    switching = false
  }
</script>

<Popover
  class={bubble(placement)}
  label={m.dock_sound()}
  placement={bubblePlacement(placement)}
  width="w-80"
  bind:open
>
  {#snippet trigger(p)}
    <button
      {...p}
      type="button"
      class={[
        "btn btn-ghost btn-square",
        compact ? "btn-xs" : "btn-sm",
        barFill(compact),
        volume.muted && "text-base-content/50",
        bubbleTrigger(open),
      ]}
      title={label}
      aria-label={label}
      {onwheel}
    >
      <Icon {icon} class="size-4" />
    </button>
  {/snippet}

  <Mixer
    {volume}
    {outputs}
    {inputs}
    {switching}
    onmaster={apply}
    onsync={onchange}
    {ontogglemute}
    onpick={pick}
    onsettings={() => {
      open = false
      native.openUrl("ms-settings:sound").catch(() => undefined)
    }}
  />
</Popover>
