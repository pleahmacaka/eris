<script lang="ts">
  import { currentLocale } from "@eris/core/store/locale.ts"
  import { m } from "@eris/i18n/messages.js"
  import { formatBytes } from "../../format"
  import { parentOf } from "../../locations"
  import {
    cancelSearch,
    randomToken,
    type Stat,
    statItems,
    type Tally,
    tallyDirs,
  } from "../../native"
  import type { Explorer } from "../../store/explorer.svelte"
  import { places } from "../../store/places.svelte"
  import {
    closeProperties,
    propertiesView,
  } from "../../store/properties.svelte"
  import ItemIcon from "../items/ItemIcon.svelte"
  import ContextMenu from "../kit/ContextMenu.svelte"
  import type { ContextMenuRequest } from "../kit/context.svelte"
  import UsageView from "./UsageView.svelte"

  let { explorer }: { explorer: Explorer } = $props()

  const ATTRIBUTES: { bit: number; label: () => string; folder: boolean }[] = [
    { bit: 0x1, label: m.files_properties_readonly, folder: false },
    { bit: 0x2, label: m.files_properties_hidden, folder: true },
    { bit: 0x4, label: m.files_properties_system, folder: true },
    { bit: 0x800, label: m.files_properties_compressed, folder: true },
    { bit: 0x4000, label: m.files_properties_encrypted, folder: true },
  ]

  let dialog = $state<HTMLDialogElement>()
  let stats = $state<Stat[]>([])
  let tally = $state<Tally | null>(null)
  let measuring = $state(false)
  let view = $state<"general" | "usage">("general")
  let menu = $state<ContextMenuRequest | null>(null)

  const reveal = (location: string, select: string | null) => {
    dialog?.close()
    explorer.go(location, select)
  }

  const closed = () => {
    menu = null
    closeProperties()
  }

  const paths = $derived(propertiesView.paths)
  const single = $derived(stats.length === 1 ? stats[0] : null)
  const drive = $derived(
    single ? places.drives.find(entry => entry.path === single.path) : undefined,
  )
  const locale = $derived(currentLocale())

  const dates = $derived(
    new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "medium" }),
  )

  const count = $derived(new Intl.NumberFormat(locale))

  const share = $derived(
    new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }),
  )

  const kinds = $derived(new Set(stats.map(stat => stat.kind)))

  const parent = $derived.by(() => {
    const found = new Set(paths.map(parentOf))

    return found.size === 1 ? [...found][0] : null
  })

  const bytes = $derived(
    stats.reduce((sum, stat) => sum + stat.size, 0) + (tally?.bytes ?? 0),
  )

  const flags = $derived(
    single
      ? ATTRIBUTES.filter(
          entry => single.attrs & entry.bit && (entry.folder || !single.dir),
        )
      : [],
  )

  const sized = (value: number) =>
    m.files_properties_bytes({
      size: formatBytes(value, locale),
      bytes: count.format(value),
    })

  $effect(() => {
    const requested = paths

    if (requested.length === 0) {
      dialog?.close()

      return
    }

    if (dialog && !dialog.open) {
      dialog.showModal()
    }

    let live = true
    const token = randomToken()

    stats = []
    tally = null
    measuring = false
    view = "general"

    statItems(requested)
      .then(found => {
        if (!live) {
          return
        }

        stats = found

        const folders = found
          .filter(
            stat =>
              stat.dir &&
              !places.drives.some(entry => entry.path === stat.path),
          )
          .map(stat => stat.path)

        if (folders.length > 0) {
          measuring = true
          tallyDirs(folders, token)
            .then(result => {
              if (live) {
                tally = result
              }
            })
            .catch(() => undefined)
            .finally(() => {
              if (live) {
                measuring = false
              }
            })
        }
      })
      .catch(() => undefined)

    return () => {
      live = false
      cancelSearch(token).catch(() => undefined)
    }
  })
</script>

{#snippet row(label: string, value: string)}
  <dt class="text-base-content/55">{label}</dt>
  <dd class="min-w-0 break-all select-text">{value}</dd>
{/snippet}

<dialog bind:this={dialog} class="modal" onclose={closed}>
  <div
    class={[
      "modal-box card-surface flex flex-col gap-4 transition-[max-width] duration-200 ease-out",
      view === "usage" ? "max-w-4xl" : "max-w-md",
    ]}
  >
    <div class="flex items-center gap-3">
      <ItemIcon source={single?.path ?? paths[0] ?? ""} rem={2.5} />

      <div class="flex min-w-0 flex-col">
        <h3 class="truncate text-base font-semibold">
          {single
            ? single.name
            : m.files_properties_items({ count: count.format(paths.length) })}
        </h3>

        <span class="truncate text-sm text-base-content/55">
          {kinds.size === 1 ? [...kinds][0] : m.files_properties_mixed()}
        </span>
      </div>
    </div>

    {#if single?.dir}
      <div role="tablist" class="tabs tabs-border">
        <button
          type="button"
          role="tab"
          class={["tab", view === "general" && "tab-active"]}
          aria-selected={view === "general"}
          onclick={() => (view = "general")}
        >
          {m.files_properties_general()}
        </button>

        <button
          type="button"
          role="tab"
          class={["tab", view === "usage" && "tab-active"]}
          aria-selected={view === "usage"}
          onclick={() => (view = "usage")}
        >
          {m.files_properties_usage()}
        </button>
      </div>
    {/if}

    {#if view === "usage" && single}
      {#key single.path}
        <UsageView
          path={single.path}
          expected={drive ? drive.total - drive.free : 0}
          onmenu={request => (menu = request)}
          onreveal={reveal}
        />
      {/key}
    {:else}
      <dl
        class="grid gap-x-4 gap-y-2 text-sm tabular-nums"
        style:grid-template-columns="auto 1fr"
      >
        {#if parent && !drive}
          {@render row(m.files_properties_location(), parent)}
        {/if}

        {#if drive}
          {@render row(
            m.files_properties_used(),
            sized(drive.total - drive.free),
          )}
          {@render row(m.files_properties_free(), sized(drive.free))}
          {@render row(m.files_properties_total(), sized(drive.total))}
        {:else}
          {@render row(
            m.files_properties_size(),
            measuring ? m.files_properties_measuring() : sized(bytes),
          )}

          {#if tally}
            {@render row(
              m.files_properties_contents(),
              m.files_properties_contents_value({
                files: count.format(tally.files),
                folders: count.format(tally.folders),
              }),
            )}
          {/if}
        {/if}

        {#if single}
          {#if single.created}
            {@render row(
              m.files_properties_created(),
              dates.format(single.created),
            )}
          {/if}

          {#if single.modified}
            {@render row(
              m.files_properties_modified(),
              dates.format(single.modified),
            )}
          {/if}

          {#if single.accessed}
            {@render row(
              m.files_properties_accessed(),
              dates.format(single.accessed),
            )}
          {/if}
        {/if}

        {#if flags.length > 0 || single?.link}
          <dt class="text-base-content/55">
            {m.files_properties_attributes()}
          </dt>

          <dd class="flex flex-wrap gap-1">
            {#each flags as flag (flag.bit)}
              <span class="badge badge-soft badge-sm">{flag.label()}</span>
            {/each}

            {#if single?.link}
              <span class="badge badge-soft badge-sm">
                {m.files_properties_link()}
              </span>
            {/if}
          </dd>
        {/if}
      </dl>

      {#if drive}
        <div class="flex flex-col gap-1.5">
          <progress
            class="progress progress-primary w-full"
            value={drive.total - drive.free}
            max={drive.total}
            aria-label={m.files_properties_used()}
          ></progress>

          <span class="text-right text-xs text-base-content/60 tabular-nums">
            {m.files_properties_used_share({
              used: formatBytes(drive.total - drive.free, locale),
              total: formatBytes(drive.total, locale),
              percent: share.format(drive.total ? (drive.total - drive.free) / drive.total : 0),
            })}
          </span>
        </div>
      {/if}
    {/if}

    <div class="modal-action mt-0">
      <button type="button" class="btn btn-sm" onclick={() => dialog?.close()}>
        {m.files_properties_close()}
      </button>
    </div>
  </div>

  <form method="dialog" class="modal-backdrop">
    <button type="submit">{m.common_close()}</button>
  </form>

  {#if menu}
    <ContextMenu
      open
      dense
      items={menu.items}
      x={menu.x}
      y={menu.y}
      placement={menu.placement}
      onclose={() => (menu = null)}
    />
  {/if}
</dialog>
