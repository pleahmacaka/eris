<script lang="ts">
import Icon from "@iconify/svelte"
import { type ToastKind, toasts } from "../../store/toast.svelte"

const ICONS: Record<ToastKind, string> = {
  success: "lucide:check",
  error: "lucide:alert-circle",
  info: "lucide:info",
}
</script>

{#if toasts.length}
  <div class="toast toast-end toast-bottom z-50">
    {#each toasts as entry (entry.id)}
      <div
        role={entry.kind === "error" ? "alert" : "status"}
        class={[
          "alert alert-soft border border-base-content/10 shadow-lg backdrop-blur-md",
          entry.kind === "success" && "alert-success",
          entry.kind === "error" && "alert-error",
        ]}
      >
        <Icon icon={ICONS[entry.kind]} class="size-4" />

        <span class="text-sm">{entry.text}</span>
      </div>
    {/each}
  </div>
{/if}
