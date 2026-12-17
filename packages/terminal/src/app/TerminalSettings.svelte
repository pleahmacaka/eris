<script lang="ts">
import {
  settings,
  TERMINAL_FONT,
  TERMINAL_SCROLL,
  TERMINAL_SIZE,
  TERMINAL_WEIGHT,
} from "@eris/core/store/settings.svelte.ts"
import { m } from "@eris/i18n/messages.js"
import Section from "@eris/ui/Section.svelte"
import Select from "@eris/ui/Select.svelte"
import SettingRow from "@eris/ui/SettingRow.svelte"
import SteppedSetting from "@eris/ui/settings/SteppedSetting.svelte"
import { shellIcon } from "../shell-icons"
import { prefs } from "./prefs.svelte"
import { defaultShell, loadShells, session } from "./tabs.svelte"

const shells = $derived(
  session.shells.map(shell => ({
    value: shell.id,
    label: shell.name,
    icon: shellIcon(shell.id),
  })),
)

$effect(() => {
  loadShells()
})
</script>

    <Section title={m.terminal()}>
      <SettingRow
        title={m.terminal_settings_shell()}
        tip={m.terminal_settings_shell_tip()}
      >
        <Select
          label={m.terminal_settings_shell()}
          options={shells}
          value={defaultShell(prefs.shell)}
          onchange={shell => (prefs.shell = shell)}
          class="w-56"
        />
      </SettingRow>
      <SettingRow
        title={m.terminal_settings_side_tabs()}
        tip={m.terminal_settings_side_tabs_tip()}
      >
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          aria-label={m.terminal_settings_side_tabs()}
          bind:checked={prefs.sideTabs}
        />
      </SettingRow>
    </Section>

    <Section title={m.terminal_settings_font()}>
      <SettingRow
        title={m.appearance_terminal_font()}
        tip={m.appearance_terminal_font_tip()}
      >
        <input
          class="input input-sm w-56"
          aria-label={m.appearance_terminal_font()}
          placeholder={TERMINAL_FONT}
          autocomplete="off"
          spellcheck="false"
          value={settings.terminalFont}
          onchange={e => settings.setTerminalFont(e.currentTarget.value.trim())}
        />
      </SettingRow>
      <SteppedSetting
        title={m.appearance_terminal_size()}
        tip={m.appearance_terminal_size_tip()}
        value={settings.terminalSize}
        range={TERMINAL_SIZE}
        onchange={settings.setTerminalSize}
      />
      <SteppedSetting
        title={m.appearance_terminal_weight()}
        tip={m.appearance_terminal_weight_tip()}
        value={settings.terminalWeight}
        range={TERMINAL_WEIGHT}
        onchange={settings.setTerminalWeight}
      />
      <SteppedSetting
        title={m.appearance_terminal_scroll()}
        tip={m.appearance_terminal_scroll_tip()}
        value={settings.terminalScroll}
        range={TERMINAL_SCROLL}
        onchange={settings.setTerminalScroll}
        unit="%"
      />
    </Section>
