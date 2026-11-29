<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { toast } from "#lib/store/toast.svelte.ts"
  import { shareError } from "./errors"
  import { type Answer, answerBrowse } from "./share"
  import { share } from "./share.svelte"

  const reply = (device: string, answer: Answer) =>
    answerBrowse(device, answer).catch(reason =>
      toast(shareError(reason), "error"),
    )
</script>

{#each share.state.browseAsks as ask (ask.id)}
  <div
    class={[
      "flex flex-col gap-2 rounded-box border border-primary/30",
      "bg-primary/5 p-3",
    ]}
  >
    <span class="text-sm">
      {m.files_devices_browse_request({ name: ask.name })}
    </span>
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        class="btn btn-xs btn-primary"
        onclick={() => reply(ask.id, "once")}
      >
        {m.files_devices_allow_once()}
      </button>
      <button
        type="button"
        class="btn btn-xs btn-soft"
        onclick={() => reply(ask.id, "always")}
      >
        {m.files_devices_allow_always()}
      </button>
      <button
        type="button"
        class="btn btn-xs btn-ghost"
        onclick={() => reply(ask.id, "deny")}
      >
        {m.files_devices_deny()}
      </button>
    </div>
  </div>
{/each}
