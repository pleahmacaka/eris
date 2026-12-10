<script lang="ts">
import { m } from "@eris/i18n/messages.js"
import { Attempt } from "@eris/ui/attempt.svelte.ts"
import ErrorAlert from "@eris/ui/ErrorAlert.svelte"
import IconButton from "@eris/ui/IconButton.svelte"
import IconInput from "@eris/ui/IconInput.svelte"

let { connect: join }: { connect: (code: string) => Promise<void> } = $props()

const attempt = new Attempt()

let code = $state("")

const connect = (value: string) =>
  attempt.run(async () => {
    await join(value)
    code = ""
  })
</script>

<div class="flex flex-col gap-3">
  <form
    class="flex gap-2"
    onsubmit={e => {
      e.preventDefault()
      connect(code)
    }}
  >
    <IconInput
      icon="lucide:ticket"
      label={m.sync_code()}
      ghost={false}
      class="flex-1"
      placeholder={m.sync_code()}
      bind:value={code}
    />
    <IconButton
      type="submit"
      icon="lucide:link"
      label={m.common_connect()}
      tone="primary"
      busy={attempt.busy}
      disabled={attempt.busy || !code.trim()}
    />
  </form>
  <ErrorAlert message={attempt.failure} />
</div>
