<script lang="ts">
import NoteEditor from "@atrix/calendar/NoteEditor.svelte"
import { logFailure } from "@atrix/core/logging.ts"
import type { SharedEvent } from "@atrix/host/calendar/shared.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { on } from "svelte/events"
import { openUrl } from "#lib/native/system.ts"
import type { EditingState } from "./editing.svelte.ts"
import type { Panel } from "./panel.svelte.ts"

let {
  panel,
  event,
  editor,
}: { panel: Panel; event: SharedEvent | null; editor: EditingState } = $props()

let dirty = false

const finish = () => {
  editor.writingNotes = false

  if (dirty) {
    dirty = false
    void editor.commit()
  }
}

$effect(() => () => {
  if (dirty) {
    dirty = false
    void editor.commit()
  }
})

const write = () => {
  editor.writingNotes = true
}

const link = (href: string) => {
  openUrl(href).catch(e => logFailure("panel open link", e))
}
</script>

<div class="mt-6 flex flex-col gap-1.5">
  <span class="text-xs font-medium text-base-content/60">{m.calendar_note()}</span>

  {#if event?.seriesDate}
    {@const occurrence = event}
    <label class="flex cursor-pointer items-center gap-1.5 text-xs text-base-content/45">
      {occurrence.notesSync ? m.panel_notes_sync_all() : m.panel_notes_sync_ask()}
      <span class="ms-auto text-base-content/60">{m.panel_notes_sync()}</span>
      <input
        type="checkbox"
        class="toggle toggle-primary toggle-xs"
        checked={occurrence.notesSync}
        onchange={e => panel.notesSync(occurrence, e.currentTarget.checked)}
      />
    </label>
  {/if}

  <div class="group relative -mx-2 px-2 py-1" {@attach node => on(node, "click", write)}>
    {#if !editor.writingNotes}
      <button
        type="button"
        class={[
          "absolute inset-0 cursor-text rounded-field",
          "transition-colors duration-120 group-hover:bg-base-content/8",
        ]}
        aria-label={m.panel_notes_write()}
        onclick={write}
      ></button>
    {/if}
    <div class="relative">
      {#if editor.writingNotes || editor.draft.notes.trim()}
        <NoteEditor
          markdown={editor.draft.notes}
          editable={editor.writingNotes}
          placeholder={m.panel_notes_write()}
          knowledge={panel.knowledge}
          onopendoc={panel.openDoc}
          onlink={link}
          onchange={notes => {
            editor.draft.notes = notes
            dirty = true
          }}
          onfinish={finish}
          focusOnOpen
          fit
        />
      {:else}
        <span class="pointer-events-none text-sm text-base-content/45">
          {m.panel_notes_write()}
        </span>
      {/if}
    </div>
  </div>
</div>
