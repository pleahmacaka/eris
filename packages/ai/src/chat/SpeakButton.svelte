<script lang="ts">
import { voice } from "@atrix/host/voice/voice.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import IconButton from "@atrix/ui/IconButton.svelte"

let { text }: { text: string } = $props()

let playing = $state(false)

const toggle = async () => {
  if (playing) {
    voice.stopSpeaking()
    playing = false

    return
  }

  playing = true

  try {
    await voice.speak(text)
  } finally {
    playing = false
  }
}
</script>

{#if voice.canSpeak}
  <IconButton
    icon={playing ? "lucide:square" : "lucide:volume-2"}
    label={playing ? m.voice_stop_reading() : m.voice_read()}
    size="xs"
    aria-pressed={playing}
    onclick={toggle}
  />
{/if}
