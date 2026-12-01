<script lang="ts">
import { type Components, loadComponents, saveComponents } from "@atrix/core/components.ts"
import { startAppearance } from "@atrix/core/store/appearance.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { ensureDevice } from "@atrix/shell/device.ts"
import {
  setLauncherShortcut,
  setWinKeyCapture,
} from "@atrix/shell/native/dock.ts"
import { hideWindow, onWindowShown } from "@atrix/shell/native/windows.ts"
import { TRIGGERS } from "@atrix/shell/settings/desktopSettings.ts"
import FilesDefaultRows from "@atrix/shell/settings/FilesDefaultRows.svelte"
import { type DeviceSettings, updateDevice } from "@atrix/shell/settings/index.ts"
import LauncherShortcut from "@atrix/shell/settings/LauncherShortcut.svelte"
import { Attempt } from "@atrix/ui/attempt.svelte.ts"
import ErrorAlert from "@atrix/ui/ErrorAlert.svelte"
import IconButton from "@atrix/ui/IconButton.svelte"
import Section from "@atrix/ui/Section.svelte"
import Segmented from "@atrix/ui/Segmented.svelte"
import SettingRow from "@atrix/ui/SettingRow.svelte"
import ToggleRow from "@atrix/ui/settings/ToggleRow.svelte"
import { enable as enableAutostart } from "@tauri-apps/plugin-autostart"
import { relaunch } from "@tauri-apps/plugin-process"
import { isEqual } from "es-toolkit"

type Choices = Pick<
  DeviceSettings,
  "features" | "launcherTrigger" | "launcherShortcut"
>

let launched = $state<Components | null>(null)

let components = $state<Components | null>(null)

let choices = $state<Choices | null>(null)

const finishing = new Attempt()

const setComponent = (key: keyof Components, on: boolean) => {
  if (components) {
    components[key] = on
  }
}

const choose = <K extends keyof Choices>(key: K, value: Choices[K]) => {
  if (choices) {
    choices[key] = value
  }
}

const restart = $derived(
  launched !== null && components !== null && !isEqual(launched, components),
)

const load = async () => {
  const [saved, device] = await Promise.all([loadComponents(), ensureDevice()])

  launched = saved
  components = { ...saved }
  choices = {
    features: device.features,
    launcherTrigger: device.launcherTrigger,
    launcherShortcut: device.launcherShortcut,
  }
}

$effect(() => {
  finishing.run(load)

  const stop = onWindowShown("onboarding", () => finishing.run(load))

  return () => {
    stop.then(unlisten => unlisten())
  }
})

$effect(() => startAppearance())

const dismiss = () =>
  finishing.run(async () => {
    if (launched) {
      await saveComponents($state.snapshot(launched))
    }

    await hideWindow("onboarding")
  })

const finish = () =>
  finishing.run(async () => {
    if (!components || !choices) {
      return
    }

    const { features, launcherTrigger, launcherShortcut } = choices

    if (components.shell) {
      await setLauncherShortcut(
        features.launcher && launcherTrigger !== "win" ? launcherShortcut : null,
      ).catch(() => {
        throw new Error(m.desktop_shortcut_failed())
      })
      await setWinKeyCapture(features.launcher && launcherTrigger !== "shortcut")
    }

    await saveComponents($state.snapshot(components))
    await enableAutostart().catch(() => undefined)
    await updateDevice(d => ({
      ...d,
      launcherTrigger,
      launcherShortcut,
      onboarded: true,
    }))

    if (restart) {
      await relaunch()
    } else {
      await hideWindow("onboarding")
    }
  })
</script>

<main
  class="window-frame flex h-dvh min-h-0 flex-col overflow-hidden bg-base-200"
  data-frame
>
  <header data-tauri-drag-region class="flex items-center gap-3 px-6 pt-5 pb-2">
    <img src="/favicon.svg" alt="" class="pointer-events-none size-5" />
    <h1 class="pointer-events-none min-w-0 flex-1 truncate text-base font-semibold">
      {m.desktop_setup_title()}
    </h1>
    <IconButton
      icon="lucide:x"
      label={m.common_close()}
      onclick={dismiss}
    />
  </header>
  <div class="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-2">
    <p class="px-1 text-sm text-base-content/70">{m.desktop_setup_text()}</p>
    {#if components && choices}
      <Section title={m.desktop_product_de()}>
        <ToggleRow
          title={m.desktop_component_shell()}
          tip={components.agent
            ? m.desktop_component_shell_tip()
            : m.desktop_component_keep_one_tip()}
          checked={components.shell}
          disabled={!components.agent}
          onchange={on => setComponent("shell", on)}
        />
        <ToggleRow
          title={m.desktop_component_files()}
          tip={m.desktop_component_files_tip()}
          checked={components.files}
          onchange={on => setComponent("files", on)}
        />
        {#if components.files && launched?.files}
          <FilesDefaultRows />
        {/if}
        <ToggleRow
          title={m.desktop_component_terminal()}
          tip={m.desktop_component_terminal_tip()}
          checked={components.terminal}
          onchange={on => setComponent("terminal", on)}
        />
      </Section>
      <Section title={m.desktop_product_ai()}>
        <ToggleRow
          title={m.desktop_component_agent()}
          tip={components.shell
            ? m.desktop_component_agent_tip()
            : m.desktop_component_keep_one_tip()}
          checked={components.agent}
          disabled={!components.shell}
          onchange={on => setComponent("agent", on)}
        />
      </Section>
      {#if components.shell && choices.features.launcher}
        <Section title={m.desktop_launcher()}>
          <SettingRow
            title={m.desktop_launcher_trigger()}
            tip={m.desktop_launcher_trigger_tip()}
          >
            <Segmented
              label={m.desktop_launcher_trigger()}
              items={TRIGGERS}
              value={choices.launcherTrigger}
              onpick={trigger => choose("launcherTrigger", trigger)}
            />
          </SettingRow>
          {#if choices.launcherTrigger !== "win"}
            <SettingRow
              title={m.desktop_launcher_shortcut()}
              tip={m.desktop_launcher_shortcut_tip()}
            >
              <LauncherShortcut
                value={choices.launcherShortcut}
                onchange={shortcut => choose("launcherShortcut", shortcut)}
              />
            </SettingRow>
          {/if}
        </Section>
      {/if}
    {/if}
    <ErrorAlert message={finishing.failure} />
  </div>
  <footer class="flex justify-end px-6 pt-2 pb-5">
    <button
      type="button"
      class="btn btn-primary btn-sm"
      disabled={!components || finishing.busy}
      onclick={finish}
    >
      {restart ? m.update_restart() : m.desktop_setup_start()}
    </button>
  </footer>
</main>
