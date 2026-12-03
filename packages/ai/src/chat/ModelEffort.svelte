<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import type { Choice } from "@atrix/ui/IconSelect.svelte"
import { menuKeys } from "@atrix/ui/menu.ts"
import Popover from "@atrix/ui/Popover.svelte"
import Icon from "@iconify/svelte"
import { untrack } from "svelte"
import ModelLabel from "./ModelLabel.svelte"

const SEARCH_MIN = 8

let {
  models,
  model,
  efforts = [],
  effort = "",
  onmodel = () => {},
  oneffort = () => {},
  locked = false,
  title,
}: {
  models: Choice[]
  model: string
  efforts?: Choice[]
  effort?: string
  onmodel?: (value: string) => void
  oneffort?: (value: string) => void
  locked?: boolean
  title?: string
} = $props()

let open = $state(false)

let sliding = $state<number | null>(null)

let query = $state("")

let opened = $state<string[]>([])

const level = $derived(
  sliding ?? Math.max(0, efforts.findIndex(c => c.value === effort)),
)

const modelName = $derived(
  models.find(c => c.value === model)?.name ?? (locked && model ? model : m.chat_model()),
)

const effortName = $derived(efforts.find(c => c.value === effort)?.name)

const fresh = $derived(models.filter(c => !c.older))

const searching = $derived(fresh.length > SEARCH_MIN)

// ids carry their provider before the separator, so groups fold on it
const providerOf = (value: string) => {
  const at = value.indexOf("/")

  return at > 0 ? value.slice(0, at) : ""
}

const groups = $derived.by(() => {
  const q = query.trim().toLowerCase()
  const map = new Map<string, Choice[]>()

  for (const choice of fresh) {
    if (q && !`${choice.value} ${choice.name}`.toLowerCase().includes(q)) {
      continue
    }

    const key = providerOf(choice.value)
    const pool = map.get(key)

    if (pool) {
      pool.push(choice)
    } else {
      map.set(key, [choice])
    }
  }

  return [...map.entries()]
})

const grouped = $derived(groups.length > 1)

const filtering = $derived(query.trim() !== "")

const shown = (key: string) =>
  !grouped || filtering || key === "" || opened.includes(key)

const toggle = (key: string) => {
  if (opened.includes(key)) {
    opened = opened.filter(k => k !== key)
  } else {
    opened = [...opened, key]
  }
}

// reopening the picker puts the selected model's group in front and clears the filter
$effect(() => {
  if (!open) {
    return
  }

  untrack(() => {
    query = ""

    const key = providerOf(model)

    opened = key ? [key] : []
  })
})
</script>

{#if locked && efforts.length === 0}
  <span class="inline-flex h-6 max-w-72 min-w-0 items-center gap-1 px-2 text-xs" title={title ?? model}>
    <ModelLabel name={modelName} effort={effortName} />
  </span>
{:else}
  <Popover label={m.chat_model()} placement="top-start" width="w-80" bind:open>
    {#snippet trigger(p)}
      <button {...p} type="button" class="btn btn-ghost btn-xs max-w-72 min-w-0 font-normal">
        <ModelLabel name={modelName} effort={effortName} />
      </button>
    {/snippet}
    <div role="menu" tabindex="-1" class="flex flex-col gap-2 p-1" {@attach menuKeys}>
      {#if !locked}
        {#if searching}
          <label class="flex shrink-0 items-center gap-2 px-2 pb-1">
            <Icon icon="lucide:search" class="size-4 shrink-0 opacity-50" />
            <input
              data-autofocus
              type="text"
              aria-label={m.select_search({ label: m.chat_model() })}
              placeholder={m.common_search()}
              autocomplete="off"
              spellcheck="false"
              class="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none"
              bind:value={query}
            />
          </label>
        {/if}
        <div class="flex flex-col gap-0.5">
          {#each groups as [key, pool] (key)}
            {#if grouped && key}
              <button
                type="button"
                class="flex w-full cursor-pointer items-center gap-1.5 rounded-field px-2.5 py-1.5 text-xs text-base-content/55 hover:bg-base-content/5"
                aria-expanded={shown(key)}
                onclick={() => toggle(key)}
              >
                <Icon
                  icon="lucide:chevron-right"
                  class={[
                    "size-3 shrink-0 opacity-50 transition-transform duration-140",
                    shown(key) && "rotate-90",
                  ]}
                />
                <span class="min-w-0 flex-1 truncate text-start font-medium">{key}</span>
                <span class="shrink-0 tabular-nums">{pool.length}</span>
              </button>
            {/if}
            {#if shown(key)}
              {#each pool as choice (choice.value)}
                {@const picked = choice.value === model}
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={picked}
                  class={[
                    "flex min-w-0 cursor-pointer items-center gap-2 rounded-field px-2.5 py-2",
                    "text-start transition-colors duration-140 focus:outline-none",
                    picked
                      ? "bg-primary/8 text-primary"
                      : "hover:bg-base-content/5 focus-visible:bg-base-content/5",
                  ]}
                  title={choice.name}
                  onclick={() => {
                    open = false
                    onmodel(choice.value)
                  }}
                >
                  <Icon icon={choice.icon ?? "lucide:cpu"} class="size-4 shrink-0 opacity-70" />
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span class="min-w-0 truncate text-sm">{choice.name}</span>
                    {#if choice.detail}
                      <span class={["min-w-0 truncate text-xs", !picked && "text-base-content/55"]}>
                        {choice.detail}
                      </span>
                    {/if}
                  </span>
                  {#if picked}
                    <Icon icon="lucide:check" class="size-3.5 shrink-0" />
                  {/if}
                </button>
              {/each}
            {/if}
          {/each}
        </div>
      {/if}
      {#if efforts.length > 0}
        <div class="flex flex-col gap-2 px-2 pb-2">
          <input
            type="range"
            class="range range-primary range-lg w-full"
            min="0"
            max={efforts.length - 1}
            step="1"
            value={level}
            aria-label={m.chat_effort()}
            aria-valuetext={efforts[level]?.name}
            oninput={e => {
              sliding = Number(e.currentTarget.value)
            }}
            onchange={e => {
              sliding = null
              oneffort(efforts[Number(e.currentTarget.value)].value)
            }}
          />
          <div class="flex justify-between text-xs text-base-content/60">
            {#each efforts as choice, i (choice.value)}
              <span class={[i === level && "font-semibold text-primary"]}>{choice.name}</span>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </Popover>
{/if}
