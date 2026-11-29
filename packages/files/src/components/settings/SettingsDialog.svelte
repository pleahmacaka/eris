<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { getVersion } from "@tauri-apps/api/app"
  import { toast } from "#lib/store/toast.svelte.ts"
  import { parentOf } from "../../locations"
  import { logFile } from "../../native"
  import { archives } from "../../store/archive.svelte"
  import type { Explorer } from "../../store/explorer.svelte"
  import { prefs, resetPrefs } from "../../store/prefs.svelte"
  import TranscribeSettings from "../audio/TranscribeSettings.svelte"
  import Confirm from "../kit/Confirm.svelte"
  import PrefsWindow, { type PrefsPage } from "../kit/PrefsWindow.svelte"
  import Row from "../kit/Row.svelte"
  import Section from "../kit/Section.svelte"
  import DeviceSettings from "../share/DeviceSettings.svelte"
  import TerminalSettings from "../terminal/TerminalSettings.svelte"
  import DecorSettings from "./DecorSettings.svelte"
  import DefaultAppRows from "./DefaultAppRows.svelte"
  import MenuSettings from "./MenuSettings.svelte"
  import SidebarSettings from "./SidebarSettings.svelte"

  type Toggle =
    | "showHidden"
    | "showExtensions"
    | "preview"
    | "selectionInMore"
    | "compactToolbar"

  let {
    open = $bindable(false),
    standalone = false,
    explorer,
  }: { open?: boolean; standalone?: boolean; explorer: Explorer } = $props()

  const PAGES: [string, string, () => string][] = [
    ["general", "lucide:settings-2", m.files_settings_pages_general],
    ["decor", "lucide:highlighter", m.files_settings_pages_decor],
    ["sidebar", "lucide:panel-left", m.files_settings_pages_sidebar],
    [
      "contextMenu",
      "lucide:square-menu",
      m.files_settings_pages_context_menu,
    ],
    ["defaultApp", "lucide:folder-check", m.files_settings_pages_default_app],
    ["terminal", "lucide:square-terminal", m.files_settings_pages_terminal],
    ["transcribe", "lucide:audio-lines", m.files_settings_pages_transcribe],
    ["devices", "lucide:share-2", m.files_settings_pages_devices],
    ["about", "lucide:info", m.files_settings_pages_about],
  ]

  let dialog = $state<HTMLDialogElement>()
  let page = $state("general")
  let version = $state("")
  let resetting = $state(false)

  const pages = $derived<PrefsPage[]>(
    PAGES.map(([id, icon, label]) => ({ id, icon, label: label() })),
  )

  $effect(() => {
    if (!dialog) {
      return
    }

    if (open && !dialog.open) {
      dialog.showModal()
      getVersion().then(value => (version = value))
    } else if (!open && dialog.open) {
      dialog.close()
    }
  })

  const showLog = async () => {
    const file = await logFile().catch(() => null)
    const folder = file && parentOf(file)

    if (!file || !folder) {
      toast(m.files_settings_no_log(), "info")

      return
    }

    open = false
    explorer.go(folder, file)
  }

  const rerunSetup = () => {
    open = false
    explorer.setupOpen = true
  }
</script>

{#snippet switchRow(key: Toggle, label: string, tip: string)}
  <Row {label} {tip}>
    <input
      type="checkbox"
      class="toggle toggle-primary"
      aria-label={label}
      bind:checked={prefs[key]}
    />
  </Row>
{/snippet}

<dialog bind:this={dialog} class="modal" onclose={() => (open = false)}>
  <div
    class={[
      "modal-box max-w-none overflow-hidden p-0",
      "border border-base-content/10 bg-base-100",
    ]}
    style:height="min(44rem, 90vh)"
    style:width="min(64rem, 94vw)"
  >
    <PrefsWindow
      title={m.files_settings_title()}
      {pages}
      bind:page
      onclose={() => (open = false)}
    >
      {#if page === "general"}
        <Section title={m.files_settings_display()}>
          {@render switchRow(
            "showHidden",
            m.files_settings_show_hidden(),
            m.files_settings_show_hidden_tip(),
          )}
          {@render switchRow(
            "showExtensions",
            m.files_settings_show_extensions(),
            m.files_settings_show_extensions_tip(),
          )}
          {@render switchRow(
            "preview",
            m.files_settings_preview_pane(),
            m.files_settings_preview_pane_hint(),
          )}
        </Section>

        <Section title={m.files_settings_toolbar()}>
          {@render switchRow(
            "compactToolbar",
            m.files_settings_compact_toolbar(),
            m.files_settings_compact_toolbar_hint(),
          )}
          {@render switchRow(
            "selectionInMore",
            m.files_settings_selection_in_more(),
            m.files_settings_selection_in_more_tip(),
          )}
        </Section>
      {:else if page === "decor"}
        <DecorSettings />
      {:else if page === "sidebar"}
        <SidebarSettings />
      {:else if page === "contextMenu"}
        <MenuSettings />
      {:else if page === "defaultApp"}
        <Section title={m.files_settings_default_app()}>
          <DefaultAppRows />
        </Section>
      {:else if page === "terminal"}
        <TerminalSettings />
      {:else if page === "transcribe"}
        <TranscribeSettings />
      {:else if page === "devices"}
        <DeviceSettings />
      {:else}
        <Section title={m.files_settings_about_title()}>
          <Row
            label={m.files_settings_version()}
            tip={m.files_settings_version_tip()}
            value={version}
          >
            <span></span>
          </Row>

          <Row
            label={m.files_settings_archive_backend()}
            tip={m.files_settings_archive_backend_tip()}
            value={archives.bandizip
              ? m.files_settings_archive_bandizip()
              : m.files_settings_archive_builtin()}
          >
            <span></span>
          </Row>

          <Row label={m.files_settings_log()} tip={m.files_settings_log_hint()}>
            <button type="button" class="btn btn-soft btn-sm" onclick={showLog}>
              {m.files_settings_show_log()}
            </button>
          </Row>

          {#if standalone}
            <Row
              label={m.files_settings_rerun_setup()}
              tip={m.files_settings_rerun_setup_hint()}
            >
              <button
                type="button"
                class="btn btn-soft btn-sm"
                onclick={rerunSetup}
              >
                {m.files_settings_run()}
              </button>
            </Row>
          {/if}

          <Row
            label={m.files_settings_reset()}
            tip={m.files_settings_reset_hint()}
          >
            <button
              type="button"
              class="btn btn-soft btn-error btn-sm"
              onclick={() => (resetting = true)}
            >
              {m.files_settings_reset_action()}
            </button>
          </Row>
        </Section>
      {/if}
    </PrefsWindow>
  </div>

  <form method="dialog" class="modal-backdrop">
    <button type="submit">{m.common_close()}</button>
  </form>
</dialog>

<Confirm
  bind:open={resetting}
  title={m.files_settings_reset_title()}
  body={m.files_settings_reset_body()}
  action={m.files_settings_reset_action()}
  onconfirm={resetPrefs}
/>
