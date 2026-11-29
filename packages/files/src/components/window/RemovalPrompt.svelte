<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { answerRemoval, removal } from "../../store/removal.svelte"
  import Confirm from "../kit/Confirm.svelte"

  const open = () => removal.names !== null

  const name = $derived(removal.names?.join(", ") ?? "")

  const dismiss = (next: boolean) => {
    const asked = removal.names

    if (!next && asked !== null) {
      queueMicrotask(() => {
        if (removal.names === asked) {
          answerRemoval(false)
        }
      })
    }
  }
</script>

<Confirm
  bind:open={open, dismiss}
  title={removal.drive
    ? m.files_commands_disconnect()
    : m.files_remove_place_title()}
  body={removal.drive
    ? m.files_disconnect_busy_body({ name })
    : m.files_remove_place_body({ name })}
  action={removal.drive
    ? m.files_commands_disconnect()
    : m.files_remove_place_action()}
  onconfirm={() => answerRemoval(true)}
/>
