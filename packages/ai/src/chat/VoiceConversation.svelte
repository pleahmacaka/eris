<script lang="ts">
import { settings } from "@atrix/core/store/settings.svelte.ts"
import type { SessionView } from "@atrix/host/p2p/protocol.ts"
import { callState } from "@atrix/host/voice/call.svelte.ts"
import { conversation } from "@atrix/host/voice/conversation.svelte.ts"
import { voice } from "@atrix/host/voice/voice.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import IconButton from "@atrix/ui/IconButton.svelte"
import IconSelect from "@atrix/ui/IconSelect.svelte"
import { motion } from "@atrix/ui/motion.ts"
import Icon from "@iconify/svelte"
import { cubicOut } from "svelte/easing"
import { fly } from "svelte/transition"
import CallOrb from "./CallOrb.svelte"
import RunningStatus from "./RunningStatus.svelte"

let { view, onPermit }: { view: SessionView; onPermit: (optionId: string) => void } =
  $props()

const call = $derived(callState(view.running, view.items))

const error = $derived(conversation.error ?? voice.error)

const ORB_SIZE = 176

const RATES = [0.8, 1, 1.2, 1.4, 1.6]

const SHEET_MS = 160

let now = $state(Date.now())

$effect(() => {
  const timer = setInterval(() => {
    now = Date.now()
  }, 1000)

  return () => clearInterval(timer)
})

const elapsed = $derived(
  conversation.startedAt
    ? Math.max(0, Math.floor((now - conversation.startedAt) / 1000))
    : 0,
)

const clock = $derived(
  `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`,
)

const collapse = () => {
  conversation.full = false
}

const tile = [
  "btn h-12 w-full rounded-box border-0 bg-base-content/8 shadow-none",
  "transition-colors duration-140 hover:bg-base-content/12",
]
</script>

<svelte:window
  onkeydown={e => {
    if (e.key === "Escape") {
      e.preventDefault()
      collapse()
    }
  }}
/>

<div
  class="absolute inset-x-0 bottom-0 z-30 flex max-h-full justify-center sm:p-3"
  transition:fly={{ y: "100%", duration: motion(SHEET_MS), easing: cubicOut }}
>
  <section
    class={[
      "flex max-h-full w-full max-w-xl min-w-0 flex-col gap-4 overflow-hidden",
      "rounded-t-box border border-base-300 bg-raised px-4 pt-2 pb-4 shadow-xl",
      "sm:rounded-box sm:pt-4 dark:border-base-content/16 dark:shadow-black/60",
    ]}
    aria-label={m.voice_conversation()}
  >
    <button
      type="button"
      class="mx-auto h-1 w-10 shrink-0 cursor-pointer rounded-full bg-base-content/20 sm:hidden"
      aria-label={m.voice_collapse()}
      onclick={collapse}
    ></button>
    <header class="flex min-w-0 items-center gap-3">
      <div class="flex min-w-0 flex-1 flex-col">
        <span class="text-xs text-base-content/60">{m.voice_talking_in()}</span>
        <span class="truncate font-semibold" title={view.title}>{view.title}</span>
      </div>
      <span
        class="text-sm text-base-content/60 tabular-nums"
        role="timer"
        aria-label={m.voice_duration()}
      >
        {clock}
      </span>
      <IconButton icon="lucide:chevron-down" label={m.voice_collapse()} onclick={collapse} />
    </header>
    <div class="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto">
      <CallOrb {call} size={ORB_SIZE} class="size-44 shrink-0" />
      <div class="flex min-w-0 flex-col items-center gap-2" aria-live="polite">
        <p class="text-sm text-base-content/70">{call.status}</p>
        {#if call.thinking && view.running}
          <RunningStatus since={view.since} tokens={view.tokens} agents={view.agents} />
        {:else if !voice.speaking && !call.thinking}
          <progress
            class={["progress w-24", call.quiet ? "opacity-40" : "progress-primary"]}
            value={Math.round(conversation.mic * 100)}
            max="100"
            aria-label={m.voice_level()}
          ></progress>
        {/if}
      </div>
      {#if call.said || call.reply}
        <div class="flex w-full min-w-0 flex-col gap-3 self-stretch text-sm">
          {#if call.said}
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="text-xs text-base-content/50">{m.voice_you()}</span>
              <p
                class={[
                  "line-clamp-3 break-keep transition-colors duration-140",
                  call.hearing ? "text-base-content/80" : "text-base-content/60",
                ]}
              >
                {call.said}
              </p>
            </div>
          {/if}
          {#if call.reply}
            <p class="line-clamp-6 break-keep">{call.reply}</p>
          {/if}
        </div>
      {/if}
      {#if view.ask}
        <div class="flex w-full flex-col items-center gap-3">
          <p class="flex min-w-0 items-start gap-2 text-sm font-semibold">
            <Icon icon="lucide:shield-alert" class="mt-0.5 size-4 shrink-0 text-warning" />
            <span class="min-w-0 break-words">{m.chat_permission({ title: view.ask.title })}</span>
          </p>
          <div class="flex flex-wrap justify-center gap-2">
            {#each view.ask.options as option (option.optionId)}
              <button
                type="button"
                class={["btn btn-sm", option.kind.startsWith("allow") ? "btn-primary" : "btn-ghost"]}
                onclick={() => onPermit(option.optionId)}
              >
                {option.name}
              </button>
            {/each}
          </div>
        </div>
      {/if}
      {#if error}
        <div role="alert" class="alert alert-error alert-soft w-full">
          <Icon icon="lucide:circle-alert" class="size-4 shrink-0" />
          <span class="min-w-0 break-keep">{error}</span>
          {#if call.failed}
            <button type="button" class="btn btn-sm" onclick={conversation.retry}>
              {m.voice_retry()}
            </button>
          {/if}
        </div>
      {/if}
    </div>
    <div class="grid shrink-0 grid-cols-4 gap-2">
      <button
        type="button"
        class={[tile, call.muted && "bg-primary/8 text-primary"]}
        aria-label={call.muted ? m.voice_unmute() : m.voice_mute()}
        aria-pressed={call.muted}
        title={call.muted ? m.voice_unmute() : m.voice_mute()}
        disabled={call.failed}
        onclick={() => conversation.setMuted(!conversation.muted)}
      >
        <Icon icon={call.muted ? "lucide:mic-off" : "lucide:mic"} class="size-5" />
      </button>
      <IconSelect
        icon="lucide:gauge"
        label={m.voice_rate()}
        value={String(settings.voiceRate)}
        choices={RATES.map(r => ({ value: String(r), name: m.voice_rate_value({ rate: r }) }))}
        ghost={false}
        class="select-lg h-12 w-full rounded-box border-0 bg-base-content/8"
        onchange={value => voice.setRate(Number(value))}
      />
      <button
        type="button"
        class={tile}
        aria-label={m.voice_stop_reply()}
        title={m.voice_stop_reply()}
        disabled={!voice.speaking}
        onclick={voice.stopSpeaking}
      >
        <Icon icon="lucide:volume-x" class="size-5" />
      </button>
      <button
        type="button"
        class="btn btn-error h-12 w-full rounded-box"
        aria-label={m.voice_end()}
        title={m.voice_end()}
        onclick={conversation.end}
      >
        <Icon icon="lucide:phone-off" class="size-5" />
      </button>
    </div>
  </section>
</div>
