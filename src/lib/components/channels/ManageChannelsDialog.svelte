<script lang="ts">
import Icon from "@iconify/svelte"
import Dialog from "#lib/components/ui/Dialog.svelte"
import type { MessageKey } from "#lib/i18n/catalogs.js"
import { i18n } from "#lib/i18n/i18n.svelte.js"
import type { RoomDigest } from "#lib/matrix/rooms.js"
import { type ChannelKind, splitChannels } from "#lib/matrix/spaces.js"
import { chatStore } from "#lib/store/chat.svelte.js"

type Props = { open: boolean; onclose: () => void }

const SECTIONS: { kind: ChannelKind; label: MessageKey; icon: string }[] = [
  { kind: "text", label: "channels.text.title", icon: "lucide:hash" },
  { kind: "voice", label: "voice.stage.label", icon: "lucide:volume-2" },
]

let { open, onclose }: Props = $props()

let query = $state("")

const groups = $derived(splitChannels(chatStore.channels))
const needle = $derived(query.trim().toLocaleLowerCase())
const matches = (room: RoomDigest) =>
  needle === "" ||
  room.name.toLocaleLowerCase().includes(needle) ||
  room.topic.toLocaleLowerCase().includes(needle)
const shown = (room: RoomDigest) => !chatStore.hiddenChannels.has(room.id)
const found = $derived(
  SECTIONS.some(section => groups[section.kind].some(matches)),
)
</script>

<Dialog {open} title={i18n.t("channels.manage.title")} size="medium" {onclose}>
  <label class="input mb-4 w-full">
    <Icon icon="lucide:search" class="size-4 shrink-0 text-muted" />
    <input
      type="search"
      placeholder={i18n.t("channels.manage.search")}
      aria-label={i18n.t("channels.manage.search")}
      bind:value={query}
    />
  </label>

  {#each SECTIONS as section (section.kind)}
    {@const all = groups[section.kind]}
    {@const rooms = all.filter(matches)}
    {#if rooms.length > 0}
      <section class="mb-5 last:mb-0">
        <div class="mb-2 flex items-center justify-between gap-3">
          <h3 class="font-semibold">{i18n.t(section.label)}</h3>
          <label class="flex cursor-pointer items-center gap-2 text-sm">
            {i18n.t("channels.manage.showCategory")}
            <input
              type="checkbox"
              class="toggle toggle-primary toggle-sm"
              checked={all.every(shown)}
              onchange={event =>
                chatStore.setChannelsHidden(
                  all.map(room => room.id),
                  !event.currentTarget.checked,
                )}
            />
          </label>
        </div>

        <ul class="divide-y divide-base-content/10 overflow-hidden rounded-box border border-base-content/10">
          {#each rooms as room (room.id)}
            <li>
              <label class="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-base-content/5">
                <Icon icon={section.icon} class="size-4 shrink-0 text-muted" />
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate">{room.name}</span>
                  {#if room.topic}
                    <span class="truncate text-muted text-xs">{room.topic}</span>
                  {/if}
                </span>
                <input
                  type="checkbox"
                  class="checkbox checkbox-primary checkbox-sm"
                  aria-label={i18n.t("channels.manage.show", { name: room.name })}
                  checked={shown(room)}
                  onchange={event =>
                    chatStore.setChannelsHidden([room.id], !event.currentTarget.checked)}
                />
              </label>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/each}

  {#if !found}
    <p class="py-6 text-center text-muted text-sm">{i18n.t("ui.noResults")}</p>
  {/if}
</Dialog>
