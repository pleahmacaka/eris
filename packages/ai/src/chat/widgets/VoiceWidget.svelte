<script lang="ts">
import { useComposer } from "@atrix/host/chat/composer.svelte.ts"
import { conversation } from "@atrix/host/voice/conversation.svelte.ts"
import { voice } from "@atrix/host/voice/voice.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import IconButton from "@atrix/ui/IconButton.svelte"

const composer = useComposer()

const insert = (text: string) => {
  const current = composer.text.trim()

  composer.text = current ? `${current} ${text}` : text
}

const clock = $derived(
  `${Math.floor(voice.elapsed / 60)}:${String(voice.elapsed % 60).padStart(2, "0")}`,
)

const label = $derived(
  voice.recording
    ? m.voice_stop()
    : voice.transcribing
      ? m.voice_transcribing()
      : m.voice_record(),
)

const error = $derived(conversation.error ?? voice.error)
</script>

{#if voice.ready}
  <div class="flex min-w-0 shrink-0 items-center gap-1">
    {#if error}
      <span role="alert" class="min-w-0 truncate text-xs text-error" title={error}>
        {error}
      </span>
    {/if}
    {#if composer.talking}
      <IconButton
        icon={conversation.muted ? "lucide:mic-off" : "lucide:mic"}
        label={conversation.muted ? m.voice_unmute() : m.voice_mute()}
        class={["transition-colors duration-140", conversation.muted && "bg-primary/8 text-primary"]}
        aria-pressed={conversation.muted}
        onclick={() => conversation.setMuted(!conversation.muted)}
      />
      <IconButton
        icon={conversation.full ? "lucide:chevron-down" : "lucide:chevron-up"}
        label={conversation.full ? m.voice_collapse() : m.voice_expand()}
        aria-expanded={conversation.full}
        onclick={() => {
          conversation.full = !conversation.full
        }}
      />
    {:else}
      {#if voice.recording && !voice.transcribing}
        <span class="w-9 shrink-0 text-end text-xs font-medium text-error tabular-nums" role="timer">
          {clock}
        </span>
      {/if}
      <IconButton
        icon={voice.recording ? "lucide:square" : "lucide:mic"}
        iconClass={voice.recording ? "size-3.5 animate-pulse" : "size-4"}
        {label}
        tone={voice.recording ? "error" : "ghost"}
        busy={voice.transcribing}
        class="transition-colors duration-140"
        aria-pressed={voice.recording}
        disabled={voice.transcribing || !!conversation.owner}
        onclick={() => voice.toggle(insert)}
      />
    {/if}
  </div>
{/if}
