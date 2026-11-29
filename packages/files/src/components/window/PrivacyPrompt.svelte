<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { baseName } from "../../locations"
  import { answer, pending } from "../../store/privacy.svelte"
  import Confirm from "../kit/Confirm.svelte"

  const open = () => pending.path !== null

  const dismiss = (next: boolean) => {
    const asked = pending.path

    if (!next && asked !== null) {
      queueMicrotask(() => {
        if (pending.path === asked) {
          answer(false)
        }
      })
    }
  }
</script>

<Confirm
  bind:open={open, dismiss}
  title={m.files_privacy_title()}
  body={m.files_privacy_body({ name: baseName(pending.path ?? "") })}
  action={m.files_privacy_open()}
  onconfirm={() => answer(true)}
/>
