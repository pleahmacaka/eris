<script lang="ts">
  import { m } from "@eris/i18n/messages.js"
  import Section from "@eris/ui/Section.svelte"
  import { getVersion } from "@tauri-apps/api/app"
  import { parentOf } from "../../locations"
  import { logFile, newWindow } from "../../native"
  import { archives } from "../../store/archive.svelte"
  import { prefs, resetPrefs } from "../../store/prefs.svelte"
  import TranscribeSettings from "../audio/TranscribeSettings.svelte"
  import Confirm from "../kit/Confirm.svelte"
  import Row from "../kit/Row.svelte"
  import TerminalSettings from "../terminal/TerminalSettings.svelte"
  import DecorSettings from "./DecorSettings.svelte"
  import DefaultAppRows from "./DefaultAppRows.svelte"
  import MenuSettings from "./MenuSettings.svelte"
  import type { FilesPage } from "./pages"
  import SidebarSettings from "./SidebarSettings.svelte"

  type Toggle =
    | "showHidden"
    | "showExtensions"
    | "preview"
    | "selectionInMore"
    | "compactToolbar"

  let { page }: { page: FilesPage } = $props()

  let version = $state("")
  let resetting = $state(false)
  let missingLog = $state(false)

  $effect(() => {
    getVersion().then(value => (version = value))
  })

  const showLog = async () => {
    const file = await logFile().catch(() => null)
    const folder = file && parentOf(file)

    missingLog = !folder

    if (folder) {
      await newWindow(folder).catch(() => undefined)
    }
  }

  const rerunSetup = () => {
    prefs.setupDone = false
    newWindow(null).catch(() => undefined)
  }
</script>

{#snippet switchRow(key: Toggle, label: string, tip: string)}
  <Row {label} {tip}>
    <input
      type="checkbox"
      class="toggle toggle-sm toggle-primary"
      aria-label={label}
      bind:checked={prefs[key]}
    />
  </Row>
{/snippet}

{#if page === "files-general"}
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
{:else if page === "files-decor"}
  <DecorSettings />
{:else if page === "files-sidebar"}
  <SidebarSettings />
{:else if page === "files-menu"}
  <MenuSettings />
{:else if page === "files-default"}
  <Section title={m.files_settings_default_app()}>
    <DefaultAppRows />
  </Section>
{:else if page === "files-terminal"}
  <TerminalSettings />
{:else if page === "files-transcribe"}
  <TranscribeSettings />
{:else}
  <Section title={m.files_settings_about_title()}>
    <Row
      label={m.files_settings_version()}
      tip={m.files_settings_version_tip()}
      value={version}
    />

    <Row
      label={m.files_settings_archive_backend()}
      tip={m.files_settings_archive_backend_tip()}
      value={archives.bandizip
        ? m.files_settings_archive_bandizip()
        : m.files_settings_archive_builtin()}
    />

    <Row
      label={m.files_settings_log()}
      tip={m.files_settings_log_hint()}
      value={missingLog ? m.files_settings_no_log() : undefined}
    >
      <button type="button" class="btn btn-sm" onclick={showLog}>
        {m.files_settings_show_log()}
      </button>
    </Row>

    <Row
      label={m.files_settings_rerun_setup()}
      tip={m.files_settings_rerun_setup_hint()}
    >
      <button type="button" class="btn btn-sm" onclick={rerunSetup}>
        {m.files_settings_run()}
      </button>
    </Row>

    <Row label={m.files_settings_reset()} tip={m.files_settings_reset_hint()}>
      <button
        type="button"
        class="btn btn-sm btn-error btn-soft"
        onclick={() => (resetting = true)}
      >
        {m.files_settings_reset_action()}
      </button>
    </Row>
  </Section>
{/if}

<Confirm
  bind:open={resetting}
  title={m.files_settings_reset_title()}
  body={m.files_settings_reset_body()}
  action={m.files_settings_reset_action()}
  onconfirm={resetPrefs}
/>
