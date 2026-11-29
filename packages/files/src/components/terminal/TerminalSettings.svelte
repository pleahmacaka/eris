<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { defaultShell, loadShells, session } from "@atrix/terminal/index.ts"
  import {
    fallbackManager,
    loadManagers,
    managers,
    terminal,
    terminalPrefs,
  } from "../../store/terminal.svelte"
  import Row from "../kit/Row.svelte"
  import Section from "../kit/Section.svelte"
  import Segmented from "../kit/Segmented.svelte"

  $effect(() => {
    loadShells()
    loadManagers()
  })
</script>

<Section title={m.files_terminal_title()}>
  <Row
    label={m.files_terminal_settings_position()}
    tip={m.files_terminal_settings_position_tip()}
  >
    <Segmented
      label={m.files_terminal_settings_position()}
      bind:value={
        () => terminalPrefs.position,
        position => {
          terminalPrefs.position = position
          terminal.position = null
        }
      }
      options={[
        { value: "bottom", label: m.files_terminal_settings_bottom() },
        { value: "side", label: m.files_terminal_settings_side() },
      ]}
    />
  </Row>

  <Row
    label={m.files_terminal_settings_shell()}
    tip={m.files_terminal_settings_shell_tip()}
  >
    <select
      class="select select-sm w-44"
      aria-label={m.files_terminal_settings_shell()}
      value={defaultShell(terminalPrefs.shell)}
      onchange={e => (terminalPrefs.shell = e.currentTarget.value)}
    >
      {#each session.shells as shell (shell.id)}
        <option value={shell.id}>{shell.name}</option>
      {/each}
    </select>
  </Row>

  {#if managers.installed.length > 0}
    <Row
      label={m.files_scripts_manager()}
      tip={m.files_scripts_manager_hint()}
    >
      <select
        class="select select-sm w-44"
        aria-label={m.files_scripts_manager()}
        value={fallbackManager()}
        onchange={e => (terminalPrefs.packageManager = e.currentTarget.value)}
      >
        {#each managers.installed as name (name)}
          <option value={name}>{name}</option>
        {/each}
      </select>
    </Row>
  {/if}
</Section>
