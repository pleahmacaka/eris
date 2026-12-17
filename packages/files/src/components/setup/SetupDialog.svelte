<script lang="ts">
  import { m } from "@eris/i18n/messages.js"
  import Section from "@eris/ui/Section.svelte"
  import Icon from "@iconify/svelte"
  import { type DefaultApp, defaultAppStatus } from "../../native"
  import type { Explorer } from "../../store/explorer.svelte"
  import { prefs } from "../../store/prefs.svelte"
  import Row from "../kit/Row.svelte"
  import SetupFlow, { type SetupStep } from "../kit/SetupFlow.svelte"
  import DecorSettings from "../settings/DecorSettings.svelte"
  import DefaultAppRows from "../settings/DefaultAppRows.svelte"
  import MiniExplorer from "./MiniExplorer.svelte"

  type Heading = "layout" | "tidy" | "integrate"

  let { explorer }: { explorer: Explorer } = $props()

  const STEPS: [string, () => string][] = [
    ["welcome", m.files_setup_steps_welcome],
    ["layout", m.files_setup_steps_layout],
    ["tidy", m.files_setup_steps_tidy],
    ["integrate", m.files_setup_steps_integrate],
    ["done", m.files_setup_steps_done],
  ]

  const HEADINGS: Record<Heading, { title: () => string; blurb: () => string }> =
    {
      layout: {
        title: m.files_setup_layout_title,
        blurb: m.files_setup_layout_blurb,
      },
      tidy: { title: m.files_setup_tidy_title, blurb: m.files_setup_tidy_blurb },
      integrate: {
        title: m.files_setup_integrate_title,
        blurb: m.files_setup_integrate_blurb,
      },
    }

  const FEATURES = [
    {
      id: "tabs",
      icon: "lucide:panels-top-left",
      title: m.files_setup_welcome_tabs,
      text: m.files_setup_welcome_tabs_text,
    },
    {
      id: "devices",
      icon: "lucide:monitor-smartphone",
      title: m.files_setup_welcome_devices,
      text: m.files_setup_welcome_devices_text,
    },
    {
      id: "terminal",
      icon: "lucide:square-terminal",
      title: m.files_setup_welcome_terminal,
      text: m.files_setup_welcome_terminal_text,
    },
  ]

  const LAYOUTS = [
    {
      id: "full",
      compact: false,
      title: m.files_setup_layout_full,
      text: m.files_setup_layout_full_text,
    },
    {
      id: "compact",
      compact: true,
      title: m.files_setup_layout_compact,
      text: m.files_setup_layout_compact_text,
    },
  ]

  let dialog = $state<HTMLDialogElement>()
  let at = $state(0)
  let handler = $state<DefaultApp>({ supported: false, enabled: false })

  const steps = $derived<SetupStep[]>(
    STEPS.map(([id, label]) => ({ id, label: label() })),
  )

  const onOff = (on: boolean) =>
    on ? m.files_setup_done_on() : m.files_setup_done_off()

  const summary = $derived([
    {
      icon: "lucide:panel-top",
      label: m.files_setup_done_toolbar(),
      value: prefs.compactToolbar
        ? m.files_setup_done_compact()
        : m.files_setup_done_full(),
    },
    {
      icon: "lucide:panel-right",
      label: m.files_setup_done_preview(),
      value: onOff(prefs.preview),
    },
    {
      icon: "lucide:trash-2",
      label: m.files_setup_done_cleanup(),
      value: prefs.cleanup
        ? m.files_settings_cleanup_hours_value({ hours: prefs.cleanupHours })
        : m.files_setup_done_off(),
    },
    {
      icon: "lucide:folder-check",
      label: m.files_setup_done_default_app(),
      value: onOff(handler.enabled),
    },
  ])

  const finish = () => {
    prefs.setupDone = true
    explorer.setupOpen = false
  }

  $effect(() => {
    dialog?.showModal()
    defaultAppStatus()
      .then(status => (handler = status))
      .catch(() => undefined)
  })
</script>

{#snippet heading(key: Heading)}
  <div class="mb-4">
    <h2 class="text-2xl font-semibold tracking-tight">
      {HEADINGS[key].title()}
    </h2>

    <p class="text-sm text-base-content/60">{HEADINGS[key].blurb()}</p>
  </div>
{/snippet}

{#snippet preview()}
  <div class="sticky top-0 flex flex-col gap-2">
    <MiniExplorer compact={prefs.compactToolbar} preview={prefs.preview} />
  </div>
{/snippet}

<dialog
  bind:this={dialog}
  class="modal"
  oncancel={e => {
    e.preventDefault()
    finish()
  }}
>
  <div
    class={[
      "modal-box flex max-w-none flex-col overflow-hidden p-0",
      "border border-base-content/10 bg-base-100",
    ]}
    style:height="min(42rem, 92vh)"
    style:width="min(62rem, 94vw)"
  >
    <SetupFlow
      title={m.files_setup_title()}
      {steps}
      bind:at
      startLabel={m.files_setup_start()}
      finishLabel={m.files_setup_finish()}
      onfinish={finish}
    >
      {#snippet logo()}
        <Icon icon="lucide:folder-open" class="size-5 text-primary" />
      {/snippet}

      {#snippet step(id: string)}
        {#if id === "welcome"}
          <div
            class="flex h-full flex-col items-center justify-center gap-8 text-center"
          >
            <div
              class={[
                "flex size-16 items-center justify-center rounded-box",
                "bg-primary/15 text-primary",
              ]}
            >
              <Icon icon="lucide:folder-open" class="size-8" />
            </div>

            <div>
              <h2 class="text-3xl font-semibold tracking-tight">
                {m.files_setup_welcome_title()}
              </h2>

              <p class="mt-2 text-base text-base-content/70">
                {m.files_setup_welcome_tagline()}
              </p>
            </div>

            <ul class="grid w-full max-w-2xl grid-cols-3 gap-3 text-left">
              {#each FEATURES as feature (feature.id)}
                <li class="card-surface flex flex-col gap-2 p-4">
                  <div
                    class={[
                      "flex size-8 items-center justify-center rounded-field",
                      "bg-primary/15 text-primary",
                    ]}
                  >
                    <Icon icon={feature.icon} class="size-4" />
                  </div>

                  <span class="text-sm font-semibold">{feature.title()}</span>

                  <span class="text-xs text-base-content/60">
                    {feature.text()}
                  </span>
                </li>
              {/each}
            </ul>
          </div>
        {:else if id === "layout"}
          {@render heading("layout")}

          <div
            class="grid items-start gap-6"
            style:grid-template-columns="minmax(0, 1fr) 20rem"
          >
            <div class="flex flex-col gap-6">
              <fieldset class="grid min-w-0 grid-cols-2 gap-3">
                {#each LAYOUTS as layout (layout.id)}
                  {@const active = prefs.compactToolbar === layout.compact}

                  <button
                    type="button"
                    aria-pressed={active}
                    class={[
                      "card-surface flex cursor-pointer flex-col gap-2 p-3 text-left",
                      active
                        ? "outline-2 outline-offset-2 outline-primary"
                        : "hover:outline-1 hover:outline-base-content/25",
                    ]}
                    onclick={() => (prefs.compactToolbar = layout.compact)}
                  >
                    <MiniExplorer
                      compact={layout.compact}
                      preview={false}
                      class="shadow-none"
                    />

                    <span class="text-sm font-semibold">{layout.title()}</span>

                    <span class="text-xs text-base-content/60">
                      {layout.text()}
                    </span>
                  </button>
                {/each}
              </fieldset>

              <Section title={m.files_settings_display()}>
                <Row
                  label={m.files_settings_preview_pane()}
                  tip={m.files_settings_preview_pane_hint()}
                >
                  <input
                    type="checkbox"
                    class="toggle toggle-primary"
                    aria-label={m.files_settings_preview_pane()}
                    bind:checked={prefs.preview}
                  />
                </Row>

                <Row
                  label={m.files_settings_show_hidden()}
                  tip={m.files_settings_show_hidden_tip()}
                >
                  <input
                    type="checkbox"
                    class="toggle toggle-primary"
                    aria-label={m.files_settings_show_hidden()}
                    bind:checked={prefs.showHidden}
                  />
                </Row>

                <Row
                  label={m.files_settings_show_extensions()}
                  tip={m.files_settings_show_extensions_tip()}
                >
                  <input
                    type="checkbox"
                    class="toggle toggle-primary"
                    aria-label={m.files_settings_show_extensions()}
                    bind:checked={prefs.showExtensions}
                  />
                </Row>
              </Section>
            </div>

            {@render preview()}
          </div>
        {:else if id === "tidy"}
          {@render heading("tidy")}

          <div class="flex max-w-xl flex-col gap-6">
            <DecorSettings />
          </div>
        {:else if id === "integrate"}
          {@render heading("integrate")}

          <div class="max-w-xl">
            <Section title={m.files_settings_default_app()}>
              <DefaultAppRows bind:handler windows={false} />
            </Section>
          </div>
        {:else}
          <div
            class="flex h-full flex-col items-center justify-center gap-8 text-center"
          >
            <div
              class={[
                "flex size-16 items-center justify-center rounded-box",
                "bg-success/15 text-success",
              ]}
            >
              <Icon icon="lucide:check" class="size-8" />
            </div>

            <div>
              <h2 class="text-3xl font-semibold tracking-tight">
                {m.files_setup_done_title()}
              </h2>

              <p class="mt-2 text-base text-base-content/70">
                {m.files_setup_done_blurb()}
              </p>
            </div>

            <ul
              class={[
                "card-surface w-full max-w-md text-left",
                "divide-y divide-base-content/10",
              ]}
            >
              {#each summary as entry (entry.label)}
                <li class="flex items-center gap-3 px-4 py-3">
                  <Icon
                    icon={entry.icon}
                    class="size-4 shrink-0 text-primary"
                  />

                  <span class="w-32 text-sm text-base-content/60">
                    {entry.label}
                  </span>

                  <span class="truncate text-sm font-medium">
                    {entry.value}
                  </span>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      {/snippet}
    </SetupFlow>
  </div>
</dialog>
