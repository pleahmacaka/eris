<script lang="ts">
import { appTitleOf } from "@atrix/host/apps/app.ts"
import { apps } from "@atrix/host/apps/apps.svelte.ts"
import { toFilePart } from "@atrix/host/chat/attachments.ts"
import { blocksOf } from "@atrix/host/chat/blocks.ts"
import {
  type ChatLike,
  chatFor,
  gatewayOf,
  paceOf,
} from "@atrix/host/chat/live.svelte.ts"
import { queues, shiftQueue } from "@atrix/host/chat/queue.svelte.ts"
import { quoteInto } from "@atrix/host/chat/quote.ts"
import { pinToggles, stickBottom } from "@atrix/host/chat/scroll.ts"
import { OPENROUTER_ID } from "@atrix/host/store/gatewayCatalog.ts"
import { local, type StoredChat } from "@atrix/host/store/local.svelte.ts"
import { panes, usePane } from "@atrix/host/store/panes.svelte.ts"
import { CHAT_HOST, chatView } from "@atrix/host/voice/chatCall.ts"
import { conversation } from "@atrix/host/voice/conversation.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { Attempt } from "@atrix/ui/attempt.svelte.ts"
import EmptyState from "@atrix/ui/EmptyState.svelte"
import ErrorAlert from "@atrix/ui/ErrorAlert.svelte"
import { untrack } from "svelte"
import Composer from "./Composer.svelte"
import ModelInput from "./ModelInput.svelte"
import ModelMessage from "./ModelMessage.svelte"
import SidePanel from "./SidePanel.svelte"
import VoiceConversation from "./VoiceConversation.svelte"

let { stored, remote }: { stored: StoredChat; remote?: ChatLike } = $props()

const pane = usePane()

const attempt = new Attempt()

const chat = $derived(remote ?? chatFor(stored))

const busy = $derived(chat.status === "submitted" || chat.status === "streaming")

const connected = $derived(!!gatewayOf(stored))

const empty = $derived(chat.messages.length === 0 && !busy)

const failure = $derived(attempt.failure ?? chat.error?.message ?? null)

const talking = $derived(conversation.owner === stored.id)

const send = (text: string, files: File[]) =>
  attempt.run(async () =>
    chat.sendMessage({
      text,
      files: await Promise.all(files.map(f => toFilePart(f))),
    }),
  )

const entries = $derived(
  chat.messages.flatMap(message =>
    message.parts.flatMap((part, i) => {
      const blocks = blocksOf(part)

      return blocks ? [{ id: `${message.id}:${i}`, blocks }] : []
    }),
  ),
)

$effect(() => {
  if (!talking) {
    return
  }

  untrack(() => conversation.shown++)

  return () => {
    conversation.shown--
  }
})

$effect(() => {
  if (queues.get(stored.id).length > 0 && !busy) {
    untrack(() => {
      const next = shiftQueue(stored.id)

      if (next) {
        send(next.text, next.files)
      }
    })
  }
})
</script>

<div class="relative flex min-h-0 flex-1">
  <div class="relative flex min-h-0 min-w-0 flex-1 flex-col">
    {#if empty && !failure}
      <EmptyState
        centered
        icon="lucide:message-square"
        title={m.chat_empty_title()}
        text={m.chat_empty_text()}
      />
    {:else}
      <div
        class="scroll-centered flex min-h-0 flex-1 flex-col-reverse overflow-y-auto"
        {@attach pinToggles}
        {@attach stickBottom}
      >
        <div
          class="content-zoom chat-column relative mx-auto flex w-full flex-col gap-6 px-4 pt-6 pb-2"
          data-quote={stored.id}
        >
          {#each chat.messages as message (message.id)}
            <ModelMessage
              {message}
              pace={paceOf(message)}
              onAction={text => send(text, [])}
              onReply={message.role === "assistant"
                ? text => quoteInto(stored.id, text)
                : undefined}
            />
          {/each}
          {#if chat.status === "submitted"}
            <span class="loading loading-dots loading-sm opacity-60"></span>
          {/if}
          <ErrorAlert message={failure} />
        </div>
      </div>
    {/if}
    <Composer
      {busy}
      draft={stored.id}
      converse={remote ? undefined : { host: CHAT_HOST }}
      disabled={!connected}
      placeholder={connected ? m.chat_placeholder() : m.chat_connect_gateway()}
      onSend={send}
      onStop={() => chat.stop()}
    >
      {#snippet tools()}
        {#if !remote}
          <ModelInput
            gateway={stored.gateway ?? OPENROUTER_ID}
            bind:value={stored.model}
            onchange={() => local.save()}
          />
        {/if}
      {/snippet}
    </Composer>
    {#if talking && conversation.full}
      <VoiceConversation view={chatView(stored)} onPermit={() => {}} />
    {/if}
  </div>
  {#if panes.hasSide(pane?.())}
    <SidePanel
      {entries}
      onAction={text => send(text, [])}
      onSave={blocks => apps.save(appTitleOf(blocks, ""), blocks)}
    />
  {/if}
</div>
