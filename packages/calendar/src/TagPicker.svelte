<script lang="ts">
import type { EventTag } from "@atrix/host/calendar/store.ts"
import { COLOR_KEYS, COLORS, tagLabel, toColor } from "@atrix/host/calendar/tags.ts"
import { m } from "@atrix/i18n/messages.js"
import Icon from "@iconify/svelte"

let {
  tags,
  selected = $bindable(),
  oncreate,
  onupdate,
  onremove,
  focusSearch = false,
}: {
  tags: EventTag[]
  selected: string[]
  oncreate: (name: string) => Promise<string | null>
  onupdate: (tag: EventTag) => unknown
  onremove: (tag: EventTag) => unknown
  focusSearch?: boolean
} = $props()

const uid = $props.id()

let query = $state("")

let editing = $state<string | null>(null)

let confirming = $state(false)

const needle = $derived(query.trim())

const match = $derived(tags.find(t => tagLabel(t) === needle))

const shown = $derived(
  needle
    ? tags.filter(t => tagLabel(t).toLowerCase().includes(needle.toLowerCase()))
    : tags,
)

const toggle = (id: string) => {
  selected = selected.includes(id)
    ? selected.filter(t => t !== id)
    : [...selected, id]
}

const submit = async () => {
  if (match) {
    toggle(match.id)
  } else if (needle) {
    const id = await oncreate(needle)

    if (id) {
      selected = [...selected, id]
    }
  }

  query = ""
}

const edit = (id: string) => {
  editing = editing === id ? null : id
  confirming = false
}

const rename = (tag: EventTag, value: string) => {
  const name = value.trim()

  if (name && name !== tagLabel(tag)) {
    void onupdate({ ...tag, name })
  }
}

const remove = (tag: EventTag) => {
  selected = selected.filter(t => t !== tag.id)
  editing = null
  confirming = false
  void onremove(tag)
}
</script>

<div class="flex flex-col gap-1.5">
  <input
    class="input input-sm w-full"
    aria-label={m.calendar_tag_search()}
    placeholder={m.calendar_tag_search()}
    bind:value={query}
    {@attach node => {
      if (focusSearch) {
        node.focus()
      }
    }}
    onkeydown={e => {
      if (e.key === "Enter") {
        e.preventDefault()
        void submit()
      }
    }}
  />
  <ul class="-mx-1 flex max-h-72 flex-col overflow-y-auto">
    {#each shown as tag (tag.id)}
      {@const color = toColor(tag.color)}
      {@const on = selected.includes(tag.id)}
      <li
        class={[
          "group flex items-center rounded-field transition-colors duration-120",
          on ? "bg-primary/8 text-primary" : "hover:bg-base-content/8",
        ]}
      >
        <button
          type="button"
          class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-2 py-1.5 text-start text-sm"
          aria-pressed={on}
          onclick={() => toggle(tag.id)}
        >
          <span class={["size-2.5 shrink-0 rounded-full", COLORS[color].chip]}></span>
          <span class="truncate">{tagLabel(tag)}</span>
          {#if tag.hideWhileSharing}
            <Icon icon="lucide:eye-off" class="size-3 shrink-0 text-base-content/50" />
          {/if}
          {#if on}
            <Icon icon="lucide:check" class="ms-auto size-3.5 shrink-0" />
          {/if}
        </button>
        <button
          type="button"
          class={[
            "btn btn-ghost btn-square btn-xs me-1 transition-opacity duration-120",
            editing === tag.id
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
          ]}
          aria-label={m.calendar_tag_edit()}
          title={m.calendar_tag_edit()}
          aria-expanded={editing === tag.id}
          onclick={() => edit(tag.id)}
        >
          <Icon icon="lucide:ellipsis" class="size-3.5" />
        </button>
      </li>
      {#if editing === tag.id}
        <li class="mx-1 mb-1 flex flex-col gap-2 rounded-field bg-base-content/5 p-2">
          <input
            class="input input-xs w-full"
            aria-label={m.calendar_tag_name()}
            value={tagLabel(tag)}
            onchange={e => rename(tag, e.currentTarget.value)}
            onkeydown={e => {
              if (e.key === "Enter") {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
          />
          <div class="flex flex-wrap gap-1.5 px-0.5" role="radiogroup" aria-label={m.calendar_color()}>
            {#each COLOR_KEYS as option (option)}
              <input
                type="radio"
                name="{uid}-{tag.id}"
                class={[
                  "size-5 cursor-pointer appearance-none rounded-full ring-2 ring-offset-2 ring-offset-base-100",
                  "ring-transparent transition-shadow duration-120 hover:ring-base-content/25",
                  "checked:ring-base-content/70",
                  COLORS[option].chip,
                ]}
                aria-label={COLORS[option].label()}
                title={COLORS[option].label()}
                checked={color === option}
                onchange={() => onupdate({ ...tag, color: option })}
              />
            {/each}
          </div>
          <label class="flex cursor-pointer items-center justify-between gap-2 text-xs">
            <span class="flex items-center gap-1.5">
              <Icon icon="lucide:eye-off" class="size-3.5" />
              {m.panel_tag_hide()}
            </span>
            <input
              type="checkbox"
              class="toggle toggle-primary toggle-xs"
              checked={tag.hideWhileSharing}
              onchange={e => onupdate({ ...tag, hideWhileSharing: e.currentTarget.checked })}
            />
          </label>
          {#if confirming}
            <div class="flex items-center gap-1 text-xs">
              <span class="flex-1">{m.calendar_tag_confirm_delete()}</span>
              <button type="button" class="btn btn-ghost btn-xs text-error" onclick={() => remove(tag)}>
                {m.common_delete()}
              </button>
              <button type="button" class="btn btn-ghost btn-xs" onclick={() => (confirming = false)}>
                {m.common_cancel()}
              </button>
            </div>
          {:else}
            <button
              type="button"
              class="btn btn-ghost btn-xs justify-start text-error"
              onclick={() => (confirming = true)}
            >
              <Icon icon="lucide:trash-2" class="size-3.5" />
              {m.calendar_tag_delete()}
            </button>
          {/if}
        </li>
      {/if}
    {/each}
    {#if needle && !match}
      <li>
        <button
          type="button"
          class={[
            "flex w-full cursor-pointer items-center gap-2 rounded-field px-2 py-1.5 text-start text-sm",
            "transition-colors duration-120 hover:bg-base-content/8",
          ]}
          onclick={submit}
        >
          <Icon icon="lucide:plus" class="size-3.5 shrink-0" />
          <span class="truncate">{m.calendar_tag_create({ name: needle })}</span>
        </button>
      </li>
    {/if}
  </ul>
</div>
