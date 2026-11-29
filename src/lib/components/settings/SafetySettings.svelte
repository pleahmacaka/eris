<script lang="ts">
import Icon from "@iconify/svelte"
import { tooltip } from "#lib/attachments/tooltip.js"
import { i18n } from "#lib/i18n/i18n.svelte.js"
import { blocklistStore, normalizeDomain } from "#lib/store/blocklist.svelte.js"

let input = $state("")

const domain = $derived(normalizeDomain(input))
const invalid = $derived(input.trim() !== "" && domain === null)

const add = async (event: SubmitEvent) => {
  event.preventDefault()

  if (domain) {
    input = ""
    await blocklistStore.add(domain)
  }
}
</script>

<section class="flex flex-col gap-3 rounded-box border border-base-content/10 bg-base-100/50 p-6">
  <h2 class="font-bold">{i18n.t("settings.safety.title")}</h2>
  <p class="text-muted text-sm">{i18n.t("settings.safety.hint")}</p>

  <form class="flex flex-col gap-1" onsubmit={add}>
    <div class="join w-full">
      <input
        class="input join-item w-full"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        aria-label={i18n.t("settings.safety.domain")}
        placeholder="example.com"
        bind:value={input}
      />
      <button type="submit" class="btn btn-primary join-item" disabled={domain === null}>
        {i18n.t("settings.safety.add")}
      </button>
    </div>
    {#if invalid}
      <p class="text-error text-xs" role="alert">{i18n.t("settings.safety.invalid")}</p>
    {/if}
  </form>

  {#if blocklistStore.domains.length === 0}
    <p class="py-2 text-subtle text-sm">{i18n.t("settings.safety.empty")}</p>
  {:else}
    <ul class="divide-y divide-base-content/10 overflow-hidden rounded-box border border-base-content/10">
      {#each blocklistStore.domains as blocked (blocked)}
        <li class="flex items-center gap-3 px-3 py-2">
          <Icon icon="lucide:ban" class="size-4 shrink-0 text-muted" />
          <span class="min-w-0 flex-1 truncate text-sm">{blocked}</span>
          <button
            type="button"
            class="btn btn-ghost btn-square btn-sm"
            aria-label={i18n.t("settings.safety.remove", { domain: blocked })}
            {@attach tooltip(i18n.t("settings.safety.remove", { domain: blocked }))}
            onclick={() => blocklistStore.remove(blocked)}
          >
            <Icon icon="lucide:x" class="size-4" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>
